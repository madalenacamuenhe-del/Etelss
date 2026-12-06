import React, { useEffect, useRef, useState } from 'react';
import { Loader2, MessageSquare, Send, Trash2 } from 'lucide-react';
import { apiFetch } from '../../lib/api';
import type { Matrix, Subject, TutorMessage, User } from '../../types';

interface TutorChatPanelProps {
  user: User;
  subjects: Subject[];
  matrices: Matrix[];
}

const STARTER_PROMPTS = [
  'Explica-me o primeiro tema da matriz passo a passo com palavras simples.',
  'Dá-me um exemplo prático resolvido sobre a matéria da matriz.',
  'Faz-me 3 perguntas rápidas para testar o que já sei.',
];

export function TutorChatPanel({ user, subjects, matrices }: TutorChatPanelProps) {
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>(subjects[0]?.id || '');
  const [selectedMatrixId, setSelectedMatrixId] = useState<string>('');
  const [messages, setMessages] = useState<TutorMessage[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [lastFailedPrompt, setLastFailedPrompt] = useState('');
  const endRef = useRef<HTMLDivElement | null>(null);

  const subjectMatrices = matrices.filter((m) => m.subject_id === selectedSubjectId);

  useEffect(() => {
    if (!selectedSubjectId && subjects[0]?.id) {
      setSelectedSubjectId(subjects[0].id);
    }
  }, [subjects, selectedSubjectId]);

  useEffect(() => {
    if (subjectMatrices.length > 0 && !subjectMatrices.some((m) => m.id === selectedMatrixId)) {
      setSelectedMatrixId(subjectMatrices[0].id);
    } else if (subjectMatrices.length === 0) {
      setSelectedMatrixId('');
    }
  }, [selectedSubjectId, subjectMatrices, selectedMatrixId]);

  useEffect(() => {
    const loadMessages = async () => {
      setLoading(true);
      try {
        const q = selectedSubjectId ? `?subjectId=${encodeURIComponent(selectedSubjectId)}` : '';
        const res = await apiFetch<{ messages: TutorMessage[] }>(`/api/tutor/messages${q}`);
        setMessages(res.messages);
      } catch {
        // ignore load error
      } finally {
        setLoading(false);
      }
    };
    loadMessages();
  }, [selectedSubjectId]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const sendMessage = async (text: string) => {
    const clean = text.trim();
    if (!clean || sending) return;
    setError('');
    setLastFailedPrompt('');
    setInput('');
    setSending(true);

    const optimisticUser: TutorMessage = {
      id: `temp-${Date.now()}`,
      role: 'user',
      content: clean,
      created_at: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, optimisticUser]);

    try {
      const res = await apiFetch<{
        userMessage: TutorMessage;
        assistantMessage: TutorMessage;
      }>('/api/tutor/chat', {
        method: 'POST',
        body: JSON.stringify({
          subjectId: selectedSubjectId || undefined,
          matrixId: selectedMatrixId || undefined,
          message: clean,
        }),
      });
      setMessages((prev) => [
        ...prev.filter((m) => m.id !== optimisticUser.id),
        res.userMessage,
        res.assistantMessage,
      ]);
    } catch (err) {
      setMessages((prev) => prev.filter((m) => m.id !== optimisticUser.id));
      setLastFailedPrompt(clean);
      setInput((prev) => prev || clean);
      setError(err instanceof Error ? err.message : 'Erro ao enviar pergunta.');
    } finally {
      setSending(false);
    }
  };

  const handleClear = async () => {
    const q = selectedSubjectId ? `?subjectId=${encodeURIComponent(selectedSubjectId)}` : '';
    await apiFetch(`/api/tutor/messages${q}`, { method: 'DELETE' });
    setMessages([]);
  };

  return (
    <div className="flex flex-col h-[calc(100vh-11rem)] min-h-[520px] max-h-[820px] rounded-2xl bg-[#121216] border border-white/10 overflow-hidden">
      {/* Header */}
      <div className="p-4 sm:p-5 border-b border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#141418]">
        <div>
          <h1 className="font-display text-xl font-bold text-[#F5F5F7]">
            Assistente IA · Professor Particular
          </h1>
          <p className="text-xs text-[#A1A1AA]">
            Explicações em português simples para {user.gradeLevel}, sempre alinhadas com a tua
            matriz.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedSubjectId}
            onChange={(e) => setSelectedSubjectId(e.target.value)}
            className="px-3 py-2 rounded-xl bg-[#0A0A0C] border border-white/15 text-xs text-[#F5F5F7] min-h-[38px]"
          >
            <option value="">Estudo Geral</option>
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>

          {subjectMatrices.length > 0 && (
            <select
              value={selectedMatrixId}
              onChange={(e) => setSelectedMatrixId(e.target.value)}
              className="px-3 py-2 rounded-xl bg-[#0A0A0C] border border-white/15 text-xs text-[#F5F5F7] min-h-[38px] max-w-[200px]"
            >
              {subjectMatrices.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.title}
                </option>
              ))}
            </select>
          )}

          {messages.length > 0 && (
            <button
              type="button"
              onClick={handleClear}
              aria-label="Limpar conversa"
              className="p-2 rounded-xl bg-[#18181D] hover:bg-[#222229] border border-white/10 text-[#A1A1AA] hover:text-[#F87171]"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
        {loading && (
          <div className="flex items-center justify-center py-10 text-xs text-[#A1A1AA] gap-2">
            <Loader2 className="w-4 h-4 animate-spin text-[#D4AF37]" />A carregar histórico...
          </div>
        )}

        {!loading && messages.length === 0 && (
          <div className="max-w-lg mx-auto py-8 text-center space-y-5">
            <MessageSquare className="w-9 h-9 text-[#D4AF37] mx-auto" />
            <div>
              <p className="font-display text-lg font-semibold text-[#F5F5F7]">
                Em que tema da tua matriz tens dúvidas hoje?
              </p>
              <p className="text-xs text-[#A1A1AA] mt-1">
                Podes pedir explicações passo a passo, resumos, fórmulas ou resolução de exercícios.
              </p>
            </div>
            <div className="flex flex-col gap-2">
              {STARTER_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => sendMessage(prompt)}
                  className="p-3 rounded-xl bg-[#18181D] hover:bg-[#222229] border border-white/10 text-xs text-[#D4D4D8] text-left transition-colors"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
          >
            <div
              className={`max-w-[85%] sm:max-w-[75%] px-4 py-3 rounded-2xl text-sm leading-relaxed whitespace-pre-line ${
                msg.role === 'user'
                  ? 'bg-[#DC2626] text-white'
                  : 'bg-[#18181D] border border-white/10 text-[#E4E4E7]'
              }`}
            >
              {msg.content}
            </div>
          </div>
        ))}

        {sending && (
          <div className="flex justify-start">
            <div className="px-4 py-3 rounded-2xl bg-[#18181D] border border-white/10 text-xs text-[#D4AF37] flex items-center gap-2">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              O professor está a preparar a explicação...
            </div>
          </div>
        )}
        <div ref={endRef} />
      </div>

      {error && (
        <div className="px-4 py-2.5 bg-[#DC2626]/15 border-t border-[#DC2626]/30 text-xs text-[#FCA5A5] flex items-center justify-between gap-3">
          <span>{error}</span>
          {lastFailedPrompt && (
            <button
              type="button"
              disabled={sending}
              onClick={() => sendMessage(lastFailedPrompt)}
              className="px-3 py-1 rounded-lg bg-[#DC2626] hover:bg-[#B91C1C] text-white font-semibold whitespace-nowrap shrink-0"
            >
              Tentar novamente
            </button>
          )}
        </div>
      )}

      {/* Composer */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          sendMessage(input);
        }}
        className="p-3 sm:p-4 border-t border-white/10 bg-[#141418] flex gap-2"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Escreve a tua dúvida sobre a matriz..."
          className="flex-1 px-4 py-2.5 rounded-xl bg-[#0A0A0C] border border-white/15 focus:border-[#D4AF37] focus:outline-none text-sm text-[#F5F5F7] min-h-[44px]"
        />
        <button
          type="submit"
          disabled={sending || !input.trim()}
          aria-label="Enviar mensagem"
          className="px-4 py-2.5 rounded-xl bg-[#D4AF37] hover:bg-[#E5C158] text-[#0A0A0C] font-semibold text-sm min-h-[44px] inline-flex items-center gap-1.5 disabled:opacity-50 whitespace-nowrap"
        >
          <Send className="w-4 h-4" />
          <span className="hidden sm:inline">Enviar</span>
        </button>
      </form>
    </div>
  );
}
