import React, { useState } from 'react';
import {
  BookOpen,
  Calendar,
  ClipboardCheck,
  FileText,
  Image as ImageIcon,
  Loader2,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react';
import { apiFetch } from '../../lib/api';
import type { Matrix, Subject } from '../../types';
import type { WorkspaceTab } from './OverviewPanel';

const PRESET_SUBJECTS = [
  'Matemática',
  'Língua Portuguesa',
  'Física',
  'Química',
  'Biologia',
  'História',
  'Geografia',
  'Inglês',
];

interface SubjectsMatricesPanelProps {
  subjects: Subject[];
  matrices: Matrix[];
  onRefresh: () => Promise<void>;
  onNavigate: (tab: WorkspaceTab, context?: { matrixId?: string; topicId?: string }) => void;
}

interface PendingAttachment {
  name: string;
  mimeType: string;
  data: string;
  sizeKb: number;
}

export function SubjectsMatricesPanel({
  subjects,
  matrices,
  onRefresh,
  onNavigate,
}: SubjectsMatricesPanelProps) {
  const [newSubject, setNewSubject] = useState('');
  const [addingSubject, setAddingSubject] = useState(false);

  const [selectedSubjectId, setSelectedSubjectId] = useState<string>(subjects[0]?.id || '');
  const [customTitle, setCustomTitle] = useState('');
  const [rawText, setRawText] = useState('');
  const [attachments, setAttachments] = useState<PendingAttachment[]>([]);
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const activeSubjectId =
    subjects.some((s) => s.id === selectedSubjectId) ? selectedSubjectId : subjects[0]?.id || '';

  const handleAddSubject = async (name: string) => {
    const clean = name.trim();
    if (clean.length < 2) return;
    setError('');
    setAddingSubject(true);
    try {
      const res = await apiFetch<{ created: Subject[] }>('/api/subjects', {
        method: 'POST',
        body: JSON.stringify({ name: clean }),
      });
      await onRefresh();
      if (res.created?.[0]?.id) {
        setSelectedSubjectId(res.created[0].id);
      }
      setNewSubject('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao adicionar disciplina.');
    } finally {
      setAddingSubject(false);
    }
  };

  const handleDeleteSubject = async (id: string) => {
    setError('');
    try {
      await apiFetch(`/api/subjects/${id}`, { method: 'DELETE' });
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao remover disciplina.');
    }
  };

  const handleUpdateExamDate = async (id: string, examDate: string) => {
    setError('');
    try {
      await apiFetch(`/api/subjects/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ examDate: examDate || null }),
      });
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao atualizar data da prova.');
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    setError('');
    const allowed = new Set(['image/jpeg', 'image/png', 'image/webp', 'application/pdf']);

    const next: PendingAttachment[] = [];
    for (const file of files.slice(0, 4)) {
      if (!allowed.has(file.type)) {
        setError('Formato não suportado. Envia fotografias (JPG, PNG, WEBP) ou documentos PDF.');
        continue;
      }
      if (file.size > 9 * 1024 * 1024) {
        setError(`O ficheiro "${file.name}" excede o limite de 9 MB.`);
        continue;
      }
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          const result = String(reader.result || '');
          const idx = result.indexOf(',');
          resolve(idx >= 0 ? result.slice(idx + 1) : result);
        };
        reader.onerror = () => reject(new Error('Falha ao ler ficheiro.'));
        reader.readAsDataURL(file);
      });
      next.push({
        name: file.name,
        mimeType: file.type,
        data: base64,
        sizeKb: Math.round(file.size / 1024),
      });
    }

    setAttachments((prev) => [...prev, ...next].slice(0, 4));
    e.target.value = '';
  };

  const handleAnalyzeMatrix = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    if (!activeSubjectId) {
      setError('Adiciona e seleciona uma disciplina antes de enviar a matriz.');
      return;
    }
    if (!rawText.trim() && attachments.length === 0) {
      setError('Escreve os temas/subtemas ou anexa uma fotografia ou PDF da matriz.');
      return;
    }

    setAnalyzing(true);
    try {
      const res = await apiFetch<{ matrix: Matrix; overview: string }>(
        '/api/matrices/analyze',
        {
          method: 'POST',
          body: JSON.stringify({
            subjectId: activeSubjectId,
            customTitle: customTitle.trim() || undefined,
            rawText: rawText.trim(),
            attachments: attachments.map((a) => ({ mimeType: a.mimeType, data: a.data })),
          }),
        }
      );
      setCustomTitle('');
      setRawText('');
      setAttachments([]);
      setSuccessMsg(
        `Matriz "${res.matrix.title}" analisada! ${res.matrix.topics.length} temas identificados.`
      );
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao analisar a matriz.');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleDeleteMatrix = async (id: string) => {
    try {
      await apiFetch(`/api/matrices/${id}`, { method: 'DELETE' });
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao eliminar matriz.');
    }
  };

  return (
    <div className="space-y-8">
      {/* Header */}
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#F5F5F7]">
          Disciplinas e Matrizes de Prova
        </h1>
        <p className="mt-1 text-sm text-[#A1A1AA]">
          Gere as tuas disciplinas e envia a matriz em texto, fotografia ou PDF. A IA analisa
          apenas os conteúdos que constam na tua matriz.
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="p-4 rounded-xl bg-[#DC2626]/12 border border-[#DC2626]/40 text-sm text-[#FCA5A5]"
        >
          {error}
        </div>
      )}
      {successMsg && (
        <div
          role="status"
          className="p-4 rounded-xl bg-[#D4AF37]/12 border border-[#D4AF37]/40 text-sm text-[#FDE68A]"
        >
          {successMsg}
        </div>
      )}

      {/* Section 1: Subjects Manager */}
      <section className="p-6 rounded-2xl bg-[#121216] border border-white/10 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h2 className="font-display text-lg font-semibold text-[#F5F5F7]">
            01. As tuas disciplinas
          </h2>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleAddSubject(newSubject);
            }}
            className="flex gap-2"
          >
            <input
              type="text"
              value={newSubject}
              onChange={(e) => setNewSubject(e.target.value)}
              placeholder="Nova disciplina manual..."
              className="px-3.5 py-2 rounded-xl bg-[#0A0A0C] border border-white/15 text-sm text-[#F5F5F7] min-h-[40px] w-48 sm:w-60"
            />
            <button
              type="submit"
              disabled={addingSubject || newSubject.trim().length < 2}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#D4AF37] hover:bg-[#E5C158] text-[#0A0A0C] text-xs font-semibold min-h-[40px] whitespace-nowrap disabled:opacity-50"
            >
              <Plus className="w-4 h-4" />
              Adicionar
            </button>
          </form>
        </div>

        {/* Preset quick-add buttons for subjects not yet added */}
        <div className="flex flex-wrap gap-2">
          {PRESET_SUBJECTS.filter(
            (p) => !subjects.some((s) => s.name.toLowerCase() === p.toLowerCase())
          ).map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => handleAddSubject(preset)}
              className="px-3 py-1.5 rounded-lg bg-[#18181D] hover:bg-[#222229] border border-white/10 text-xs text-[#D4D4D8] inline-flex items-center gap-1 transition-colors min-h-[36px]"
            >
              <Plus className="w-3.5 h-3.5 text-[#D4AF37]" />
              {preset}
            </button>
          ))}
        </div>

        {/* Active Subjects List */}
        {subjects.length > 0 && (
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2">
            {subjects.map((subj) => {
              const isSelected = subj.id === activeSubjectId;
              return (
                <div
                  key={subj.id}
                  onClick={() => setSelectedSubjectId(subj.id)}
                  className={`p-3.5 rounded-xl border transition-colors cursor-pointer flex items-center justify-between gap-2 ${
                    isSelected
                      ? 'bg-[#D4AF37]/12 border-[#D4AF37]'
                      : 'bg-[#18181D] border-white/10 hover:border-white/25'
                  }`}
                >
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-semibold text-sm text-[#F5F5F7] truncate">{subj.name}</p>
                      <button
                        type="button"
                        aria-label={`Remover ${subj.name}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeleteSubject(subj.id);
                        }}
                        className="p-1 text-[#71717A] hover:text-[#F87171] rounded-lg transition-colors shrink-0"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                    <p className="text-xs text-[#A1A1AA] font-mono tabular-nums">
                      {subj.matrices_count || 0} matrizes
                    </p>
                    <label
                      onClick={(e) => e.stopPropagation()}
                      className="flex items-center gap-1.5 text-[11px] text-[#71717A]"
                    >
                      <span>Prova:</span>
                      <input
                        type="date"
                        value={subj.exam_date || ''}
                        onChange={(e) => handleUpdateExamDate(subj.id, e.target.value)}
                        className="bg-[#0A0A0C] border border-white/10 rounded px-1.5 py-0.5 text-[11px] text-[#D4D4D8] font-mono w-full min-w-0"
                      />
                    </label>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Section 2: Matrix Upload & AI Analysis */}
      <section className="p-6 rounded-2xl bg-[#121216] border border-white/10 space-y-5">
        <h2 className="font-display text-lg font-semibold text-[#F5F5F7]">
          02. Enviar nova matriz da prova
        </h2>

        <form onSubmit={handleAnalyzeMatrix} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#D4D4D8] mb-1.5">
                Disciplina
              </label>
              <select
                value={activeSubjectId}
                onChange={(e) => setSelectedSubjectId(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#0A0A0C] border border-white/15 text-sm text-[#F5F5F7] min-h-[44px]"
              >
                {subjects.length === 0 && <option value="">Adiciona primeiro uma disciplina</option>}
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#D4D4D8] mb-1.5">
                Título da Prova / Matriz (opcional)
              </label>
              <input
                type="text"
                value={customTitle}
                onChange={(e) => setCustomTitle(e.target.value)}
                placeholder="Ex: Teste 2.º Trimestre · Equações e Funções"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#0A0A0C] border border-white/15 text-sm text-[#F5F5F7] min-h-[44px]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#D4D4D8] mb-1.5">
              Temas e subtemas da matriz
            </label>
            <textarea
              rows={5}
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              placeholder="Escreve ou cola aqui os temas e subtemas da prova (ex: 1. Funções quadráticas: vértice, raízes e gráfico; 2. Inequações do 2.º grau...)"
              className="w-full px-3.5 py-3 rounded-xl bg-[#0A0A0C] border border-white/15 focus:border-[#D4AF37] focus:outline-none text-sm text-[#F5F5F7]"
            />
          </div>

          {/* File uploader */}
          <div>
            <label className="block text-xs font-medium text-[#D4D4D8] mb-1.5">
              Ou envia fotografias da matriz / documento PDF (até 4 ficheiros)
            </label>
            <label className="flex flex-col sm:flex-row items-center justify-center gap-3 p-5 rounded-xl border border-dashed border-white/20 hover:border-[#D4AF37]/60 bg-[#0A0A0C] cursor-pointer transition-colors">
              <Upload className="w-5 h-5 text-[#D4AF37]" />
              <span className="text-sm text-[#D4D4D8] text-center">
                Selecionar fotografias (JPG, PNG) ou PDF da matriz
              </span>
              <input
                type="file"
                multiple
                accept="image/jpeg,image/png,image/webp,application/pdf"
                onChange={handleFileUpload}
                className="hidden"
              />
            </label>

            {attachments.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-2">
                {attachments.map((att, idx) => (
                  <div
                    key={`${att.name}-${idx}`}
                    className="px-3 py-2 rounded-xl bg-[#18181D] border border-white/15 flex items-center gap-2 text-xs text-[#F5F5F7]"
                  >
                    {att.mimeType === 'application/pdf' ? (
                      <FileText className="w-4 h-4 text-[#DC2626]" />
                    ) : (
                      <ImageIcon className="w-4 h-4 text-[#D4AF37]" />
                    )}
                    <span className="truncate max-w-[180px]">{att.name}</span>
                    <span className="font-mono text-[#71717A]">{att.sizeKb}KB</span>
                    <button
                      type="button"
                      onClick={() =>
                        setAttachments((prev) => prev.filter((_, i) => i !== idx))
                      }
                      className="text-[#A1A1AA] hover:text-white ml-1"
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={analyzing || subjects.length === 0}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#DC2626] hover:bg-[#B91C1C] text-white font-semibold text-sm min-h-[46px] transition-colors disabled:opacity-50"
            >
              {analyzing && <Loader2 className="w-4 h-4 animate-spin" />}
              {analyzing ? 'A analisar matriz com IA...' : 'Analisar Matriz e Extrair Conteúdos'}
            </button>
          </div>
        </form>
      </section>

      {/* Section 3: Analyzed Matrices */}
      <section className="space-y-4">
        <h2 className="font-display text-lg font-semibold text-[#F5F5F7]">
          03. Matrizes analisadas ({matrices.length})
        </h2>

        {matrices.length === 0 ? (
          <div className="p-8 rounded-2xl bg-[#121216] border border-white/10 text-center">
            <p className="text-sm text-[#D4D4D8]">Ainda não enviaste nenhuma matriz.</p>
            <p className="text-xs text-[#71717A] mt-1">
              Preenche o formulário acima para a IA organizar os temas exatos da tua prova.
            </p>
          </div>
        ) : (
          <div className="grid md:grid-cols-2 gap-5">
            {matrices.map((mat) => (
              <div
                key={mat.id}
                className="p-6 rounded-2xl bg-[#121216] border border-white/10 flex flex-col justify-between gap-5"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs text-[#D4AF37] font-medium">
                        {mat.subject_name} · {mat.topics.length} temas
                      </p>
                      <h3 className="font-display text-lg font-bold text-[#F5F5F7] mt-0.5">
                        {mat.title}
                      </h3>
                    </div>
                    <button
                      type="button"
                      aria-label="Eliminar matriz"
                      onClick={() => handleDeleteMatrix(mat.id)}
                      className="p-1.5 text-[#71717A] hover:text-[#F87171]"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  <ul className="mt-4 space-y-2.5">
                    {mat.topics.map((topic, idx) => (
                      <li
                        key={topic.id}
                        className="p-3 rounded-xl bg-[#18181D] border border-white/5 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-[#F5F5F7]">
                            {idx + 1}. {topic.title}
                          </span>
                          <span className="font-mono text-[#A1A1AA] shrink-0 tabular-nums">
                            ~{topic.estimatedMinutes} min
                          </span>
                        </div>
                        {topic.subtopics.length > 0 && (
                          <p className="mt-1 text-[#A1A1AA] leading-relaxed">
                            {topic.subtopics.join(' · ')}
                          </p>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="pt-4 border-t border-white/10 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      onNavigate('study', {
                        matrixId: mat.id,
                        topicId: mat.topics[0]?.id,
                      })
                    }
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#D4AF37] text-[#0A0A0C] text-xs font-semibold min-h-[38px]"
                  >
                    <BookOpen className="w-3.5 h-3.5" />
                    Estudar Temas
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('simulator', { matrixId: mat.id })}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#18181D] hover:bg-[#222229] border border-white/15 text-[#F5F5F7] text-xs font-semibold min-h-[38px]"
                  >
                    <ClipboardCheck className="w-3.5 h-3.5 text-[#DC2626]" />
                    Gerar Simulado
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('plan', { matrixId: mat.id })}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#18181D] hover:bg-[#222229] border border-white/15 text-[#F5F5F7] text-xs font-semibold min-h-[38px]"
                  >
                    <Calendar className="w-3.5 h-3.5 text-[#D4AF37]" />
                    Plano de Estudo
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
