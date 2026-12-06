import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CornerDownRight,
  MessageCircle,
  RefreshCw,
  Send,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { apiFetch, getAuthToken } from '../../lib/api';
import type { OnlineChatUser, PublicChatMessage, Subject, User } from '../../types';
import { StudentAvatar } from '../BrandMark';

interface PublicChatPanelProps {
  user: User;
  subjects: Subject[];
}

const DEFAULT_SUBJECT_TAGS = [
  'Geral',
  'Matemática',
  'Língua Portuguesa',
  'Física',
  'Química',
  'Biologia',
  'História',
  'Geografia',
  'Inglês',
];

function mergeMessagesIdempotent(
  existing: PublicChatMessage[],
  incoming: PublicChatMessage[]
): PublicChatMessage[] {
  const byId = new Map<string, PublicChatMessage>();
  for (const m of existing) byId.set(m.id, m);
  for (const m of incoming) byId.set(m.id, m);
  return Array.from(byId.values()).sort(
    (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
  );
}

function formatHour(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString('pt-PT', {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

export function PublicChatPanel({ user, subjects }: PublicChatPanelProps) {
  const [messages, setMessages] = useState<PublicChatMessage[]>([]);
  const [onlineUsers, setOnlineUsers] = useState<OnlineChatUser[]>([]);
  const [typingNames, setTypingNames] = useState<string[]>([]);
  const [wsStatus, setWsStatus] = useState<'connecting' | 'connected' | 'reconnecting'>('connecting');
  const [loadingInitial, setLoadingInitial] = useState(true);

  const [subjectTag, setSubjectTag] = useState('Geral');
  const [filterTag, setFilterTag] = useState('Todas');
  const [replyTo, setReplyTo] = useState<PublicChatMessage | null>(null);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [showOnlineMobile, setShowOnlineMobile] = useState(false);

  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);
  const reconnectAttemptsRef = useRef(0);
  const unmountedRef = useRef(false);
  const lastTypingSentRef = useRef(0);
  const typingStopTimerRef = useRef<number | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  const availableTags = useMemo(() => {
    const merged = new Set<string>(DEFAULT_SUBJECT_TAGS);
    for (const s of subjects) {
      if (s.name.trim()) merged.add(s.name.trim());
    }
    return Array.from(merged);
  }, [subjects]);

  const filteredMessages = useMemo(() => {
    if (filterTag === 'Todas') return messages;
    return messages.filter((m) => m.subjectTag.toLowerCase() === filterTag.toLowerCase());
  }, [messages, filterTag]);

  const otherTypingNames = useMemo(() => {
    const myFirst = (user.fullName.split(' ')[0] || user.username).toLowerCase();
    return typingNames.filter((n) => n.toLowerCase() !== myFirst);
  }, [typingNames, user.fullName, user.username]);

  const scrollToBottom = useCallback((smooth = true) => {
    messagesEndRef.current?.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto' });
  }, []);

  // REST bootstrap fallback so history appears immediately even while WS handshakes
  const fetchSnapshot = useCallback(async () => {
    try {
      const data = await apiFetch<{
        messages: PublicChatMessage[];
        onlineUsers: OnlineChatUser[];
      }>('/api/public-chat/messages');
      setMessages((prev) => mergeMessagesIdempotent(prev, data.messages || []));
      if (Array.isArray(data.onlineUsers) && data.onlineUsers.length > 0) {
        setOnlineUsers(data.onlineUsers);
      }
    } catch {
      // Handled by WS init or user-triggered retry
    } finally {
      setLoadingInitial(false);
    }
  }, []);

  const connectWebSocket = useCallback(() => {
    if (unmountedRef.current) return;
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) return;

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const token = getAuthToken();
    const qs = token ? `?token=${encodeURIComponent(token)}` : '';
    const wsUrl = `${protocol}//${window.location.host}/ws/public-chat${qs}`;

    setWsStatus(reconnectAttemptsRef.current > 0 ? 'reconnecting' : 'connecting');

    const socket = new WebSocket(wsUrl);
    wsRef.current = socket;

    socket.onopen = () => {
      if (unmountedRef.current) {
        socket.close();
        return;
      }
      reconnectAttemptsRef.current = 0;
      setWsStatus('connected');
      setError('');
    };

    socket.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data) as {
          type?: string;
          messages?: PublicChatMessage[];
          message?: PublicChatMessage;
          messageId?: string;
          onlineUsers?: OnlineChatUser[];
          typingNames?: string[];
          error?: string;
        };

        if (data.type === 'init') {
          if (Array.isArray(data.messages)) {
            setMessages((prev) => mergeMessagesIdempotent(prev, data.messages!));
          }
          if (Array.isArray(data.onlineUsers)) {
            setOnlineUsers(data.onlineUsers);
          }
          if (Array.isArray(data.typingNames)) {
            setTypingNames(data.typingNames);
          }
          setLoadingInitial(false);
          window.setTimeout(() => scrollToBottom(false), 60);
        } else if (data.type === 'message:created' && data.message) {
          setMessages((prev) => mergeMessagesIdempotent(prev, [data.message!]));
          window.setTimeout(() => scrollToBottom(true), 40);
        } else if (data.type === 'message:deleted' && data.messageId) {
          setMessages((prev) => prev.filter((m) => m.id !== data.messageId));
        } else if (data.type === 'presence:update' && Array.isArray(data.onlineUsers)) {
          setOnlineUsers(data.onlineUsers);
        } else if (data.type === 'typing:update' && Array.isArray(data.typingNames)) {
          setTypingNames(data.typingNames);
        } else if (data.type === 'error' && data.error) {
          setError(data.error);
        }
      } catch {
        // Ignore malformed frame
      }
    };

    socket.onclose = () => {
      if (unmountedRef.current) return;
      wsRef.current = null;
      setWsStatus('reconnecting');
      const attempt = reconnectAttemptsRef.current;
      reconnectAttemptsRef.current += 1;
      const delay = Math.min(1000 * Math.pow(2, attempt), 10000);
      reconnectTimerRef.current = window.setTimeout(() => {
        connectWebSocket();
      }, delay);
    };

    socket.onerror = () => {
      // onclose handles reconnection cleanly
    };
  }, [scrollToBottom]);

  useEffect(() => {
    unmountedRef.current = false;
    fetchSnapshot();
    connectWebSocket();

    return () => {
      unmountedRef.current = true;
      if (reconnectTimerRef.current) window.clearTimeout(reconnectTimerRef.current);
      if (typingStopTimerRef.current) window.clearTimeout(typingStopTimerRef.current);
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, [connectWebSocket, fetchSnapshot]);

  const notifyTyping = (value: string) => {
    setInput(value);
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) return;

    if (!value.trim()) {
      ws.send(JSON.stringify({ type: 'typing:stop' }));
      return;
    }

    const now = Date.now();
    if (now - lastTypingSentRef.current > 2000) {
      lastTypingSentRef.current = now;
      ws.send(JSON.stringify({ type: 'typing:start' }));
    }
    if (typingStopTimerRef.current) window.clearTimeout(typingStopTimerRef.current);
    typingStopTimerRef.current = window.setTimeout(() => {
      if (wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ type: 'typing:stop' }));
      }
    }, 3200);
  };

  const handleSend = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || sending) return;

    setError('');
    setSending(true);
    const clientTempId =
      typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random()}`;

    try {
      const ws = wsRef.current;
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(
          JSON.stringify({
            type: 'message:send',
            content: trimmed,
            subjectTag,
            replyToId: replyTo?.id || null,
            clientTempId,
          })
        );
      } else {
        const res = await apiFetch<{ message: PublicChatMessage }>('/api/public-chat/messages', {
          method: 'POST',
          body: JSON.stringify({
            content: trimmed,
            subjectTag,
            replyToId: replyTo?.id || null,
            clientTempId,
          }),
        });
        if (res.message) {
          setMessages((prev) => mergeMessagesIdempotent(prev, [res.message]));
          window.setTimeout(() => scrollToBottom(true), 40);
        }
      }
      setInput('');
      setReplyTo(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível enviar o comentário.');
    } finally {
      setSending(false);
    }
  };

  const handleDeleteMessage = async (messageId: string) => {
    setError('');
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'message:delete', messageId }));
      return;
    }
    try {
      await apiFetch(`/api/public-chat/messages/${messageId}`, { method: 'DELETE' });
      setMessages((prev) => prev.filter((m) => m.id !== messageId));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao apagar comentário.');
    }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#F5F5F7]">
            Comentar ao Público
          </h1>
          <p className="mt-1 text-sm text-[#A1A1AA]">
            Sala aberta em tempo real para todos os estudantes do ESTUDA+ partilharem dúvidas,
            dicas de prova e resumos.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <span className="text-xs font-mono text-[#A1A1AA] px-3 py-1.5 rounded-lg bg-[#121216] border border-white/10">
            {wsStatus === 'connected'
              ? 'Ligado em tempo real'
              : wsStatus === 'reconnecting'
                ? 'A reconectar...'
                : 'A ligar...'}
          </span>

          <button
            type="button"
            onClick={() => setShowOnlineMobile((prev) => !prev)}
            className="lg:hidden inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#121216] border border-white/15 text-xs font-medium text-[#D4AF37]"
          >
            <Users className="w-3.5 h-3.5" />
            <span className="font-mono tabular-nums">{onlineUsers.length}</span>
            <span>online</span>
          </button>

          {wsStatus !== 'connected' && (
            <button
              type="button"
              onClick={() => {
                reconnectAttemptsRef.current = 0;
                connectWebSocket();
                fetchSnapshot();
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#18181D] hover:bg-[#222229] border border-white/15 text-xs text-[#F5F5F7]"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Atualizar
            </button>
          )}
        </div>
      </div>

      {/* Subject filter bar */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {['Todas', ...availableTags].map((tag) => {
          const active = filterTag === tag;
          return (
            <button
              key={tag}
              type="button"
              onClick={() => setFilterTag(tag)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors border ${
                active
                  ? 'bg-[#D4AF37] text-[#0A0A0C] border-[#D4AF37] font-semibold'
                  : 'bg-[#121216] text-[#A1A1AA] border-white/10 hover:text-[#F5F5F7] hover:border-white/25'
              }`}
            >
              {tag}
            </button>
          );
        })}
      </div>

      {error && (
        <div
          role="alert"
          className="p-3.5 rounded-xl bg-[#DC2626]/12 border border-[#DC2626]/40 text-xs text-[#FCA5A5]"
        >
          {error}
        </div>
      )}

      {/* Mobile Online Users Drawer */}
      {showOnlineMobile && (
        <div className="lg:hidden p-4 rounded-2xl bg-[#121216] border border-white/10 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[#D4AF37]">
              Estudantes na sala ({onlineUsers.length})
            </h2>
            <button
              type="button"
              onClick={() => setShowOnlineMobile(false)}
              className="text-xs text-[#A1A1AA] hover:text-white"
            >
              Fechar
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            {onlineUsers.map((ou) => (
              <div
                key={ou.userId}
                className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-[#18181D] border border-white/10 text-xs"
              >
                <StudentAvatar name={ou.fullName} avatarUrl={ou.avatarUrl} size="sm" />
                <span className="text-[#F5F5F7] font-medium">{ou.fullName.split(' ')[0]}</span>
                <span className="text-[#71717A]">{ou.gradeLevel}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Main Chat + Online Users Grid */}
      <div className="grid lg:grid-cols-12 gap-5 items-start">
        {/* Chat Column */}
        <section className="lg:col-span-8 rounded-2xl bg-[#121216] border border-white/10 flex flex-col overflow-hidden">
          <div className="px-5 py-3.5 border-b border-white/10 flex items-center justify-between bg-[#0E0E12]">
            <div className="flex items-center gap-2">
              <MessageCircle className="w-4 h-4 text-[#D4AF37]" />
              <span className="text-sm font-semibold text-[#F5F5F7]">
                Comentários em direto
              </span>
            </div>
            <span className="text-xs font-mono tabular-nums text-[#71717A]">
              {filteredMessages.length} mensagens
            </span>
          </div>

          {/* Messages Feed */}
          <div className="h-[430px] sm:h-[500px] overflow-y-auto p-4 sm:p-5 space-y-4">
            {loadingInitial ? (
              <p className="text-sm text-[#A1A1AA] text-center py-12">
                A carregar comentários da comunidade...
              </p>
            ) : filteredMessages.length === 0 ? (
              <div className="text-center py-16 space-y-2">
                <p className="text-sm font-medium text-[#D4D4D8]">
                  Ainda não há comentários{filterTag !== 'Todas' ? ` em ${filterTag}` : ''}.
                </p>
                <p className="text-xs text-[#71717A]">
                  Sê o primeiro a partilhar uma dúvida ou dica de estudo com os colegas.
                </p>
              </div>
            ) : (
              filteredMessages.map((msg) => {
                const isOwn = msg.userId === user.id;
                return (
                  <article
                    key={msg.id}
                    className={`p-4 rounded-xl border transition-colors ${
                      isOwn
                        ? 'bg-[#18181D] border-[#D4AF37]/30'
                        : 'bg-[#0E0E12] border-white/10'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <StudentAvatar
                          name={msg.authorName}
                          avatarUrl={msg.authorAvatar}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                            <span className="text-sm font-semibold text-[#F5F5F7] truncate">
                              {msg.authorName}
                            </span>
                            <span className="text-xs text-[#71717A]">@{msg.authorUsername}</span>
                            {msg.authorGrade && (
                              <span className="text-[11px] text-[#A1A1AA]">
                                · {msg.authorGrade}
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-2 text-[11px] text-[#D4AF37]">
                            <span>{msg.subjectTag}</span>
                            <span className="text-[#71717A] font-mono tabular-nums">
                              · {formatHour(msg.createdAt)}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => setReplyTo(msg)}
                          className="px-2 py-1 rounded-lg text-[11px] text-[#A1A1AA] hover:text-[#D4AF37] hover:bg-white/[0.05] transition-colors"
                        >
                          Responder
                        </button>
                        {isOwn && (
                          <button
                            type="button"
                            aria-label="Apagar comentário"
                            onClick={() => handleDeleteMessage(msg.id)}
                            className="p-1.5 rounded-lg text-[#71717A] hover:text-[#F87171] hover:bg-[#DC2626]/10 transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    {msg.replyToId && msg.replyToAuthor && (
                      <div className="mt-2.5 px-3 py-2 rounded-lg bg-[#0A0A0C] border border-white/10 text-xs text-[#A1A1AA]">
                        <span className="text-[#D4AF37] font-medium inline-flex items-center gap-1">
                          <CornerDownRight className="w-3 h-3" />
                          Em resposta a {msg.replyToAuthor}:
                        </span>{' '}
                        <span className="text-[#A1A1AA]">
                          {msg.replyToSnippet}
                          {msg.replyToSnippet && msg.replyToSnippet.length >= 90 ? '...' : ''}
                        </span>
                      </div>
                    )}

                    <p className="mt-2.5 text-sm text-[#E4E4E7] leading-relaxed whitespace-pre-wrap break-words">
                      {msg.content}
                    </p>
                  </article>
                );
              })
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Typing status + Composer */}
          <div className="border-t border-white/10 bg-[#0E0E12] p-4 space-y-2.5">
            {otherTypingNames.length > 0 && (
              <p className="text-xs text-[#D4AF37]">
                {otherTypingNames.slice(0, 3).join(', ')}{' '}
                {otherTypingNames.length === 1 ? 'está a escrever...' : 'estão a escrever...'}
              </p>
            )}

            {replyTo && (
              <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#18181D] border border-[#D4AF37]/35 text-xs">
                <div className="min-w-0 truncate text-[#D4D4D8]">
                  A responder a <strong className="text-[#D4AF37]">{replyTo.authorName}</strong>:{' '}
                  {replyTo.content}
                </div>
                <button
                  type="button"
                  onClick={() => setReplyTo(null)}
                  className="text-[#A1A1AA] hover:text-white shrink-0"
                  aria-label="Cancelar resposta"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            <form onSubmit={handleSend} className="space-y-2.5">
              <div className="flex flex-col sm:flex-row gap-2">
                <select
                  aria-label="Disciplina do comentário"
                  value={subjectTag}
                  onChange={(e) => setSubjectTag(e.target.value)}
                  className="px-3 py-2 rounded-xl bg-[#121216] border border-white/15 text-xs text-[#F5F5F7] min-h-[42px] sm:w-44 shrink-0"
                >
                  {availableTags.map((tag) => (
                    <option key={tag} value={tag}>
                      {tag}
                    </option>
                  ))}
                </select>

                <input
                  type="text"
                  maxLength={800}
                  value={input}
                  onChange={(e) => notifyTyping(e.target.value)}
                  placeholder="Escreve o teu comentário ou dúvida para todos verem..."
                  className="flex-1 px-3.5 py-2.5 rounded-xl bg-[#121216] border border-white/15 focus:border-[#D4AF37] focus:outline-none text-sm text-[#F5F5F7] min-h-[42px]"
                />

                <button
                  type="submit"
                  disabled={sending || !input.trim()}
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#DC2626] hover:bg-[#B91C1C] text-white font-semibold text-sm min-h-[42px] transition-colors disabled:opacity-50 shrink-0"
                >
                  <Send className="w-4 h-4" />
                  <span>Enviar</span>
                </button>
              </div>
              <div className="flex items-center justify-between text-[11px] text-[#71717A]">
                <span>A comentar como {user.fullName} (@{user.username})</span>
                <span className="font-mono tabular-nums">{input.length}/800</span>
              </div>
            </form>
          </div>
        </section>

        {/* Online Users Sidebar (Desktop) */}
        <aside className="hidden lg:block lg:col-span-4 p-5 rounded-2xl bg-[#121216] border border-white/10 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-semibold text-[#F5F5F7] flex items-center gap-2">
              <Users className="w-4 h-4 text-[#D4AF37]" />
              <span>Na sala agora</span>
            </h2>
            <span className="text-xs font-mono tabular-nums text-[#D4AF37]">
              {onlineUsers.length} online
            </span>
          </div>

          {onlineUsers.length === 0 ? (
            <p className="text-xs text-[#71717A]">
              A aguardar ligação em tempo real...
            </p>
          ) : (
            <ul className="space-y-2.5 max-h-[480px] overflow-y-auto pr-1">
              {onlineUsers.map((ou) => (
                <li
                  key={ou.userId}
                  className="p-2.5 rounded-xl bg-[#18181D] border border-white/5 flex items-center gap-3"
                >
                  <StudentAvatar name={ou.fullName} avatarUrl={ou.avatarUrl} size="sm" />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-[#F5F5F7] truncate">
                      {ou.fullName}
                      {ou.userId === user.id ? ' (Tu)' : ''}
                    </p>
                    <p className="text-[11px] text-[#A1A1AA] truncate">
                      @{ou.username} · {ou.gradeLevel}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )}

          <div className="pt-3 border-t border-white/10 text-xs text-[#71717A] leading-relaxed">
            Conversa com respeito, ajuda os colegas nas matérias das provas e partilha métodos
            de estudo que funcionam contigo.
          </div>
        </aside>
      </div>
    </div>
  );
}
