import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Calendar,
  CheckCircle2,
  Eye,
  EyeOff,
  FileText,
  KeyRound,
  Lock,
  Mail,
  ShieldCheck,
  Target,
  User as UserIcon,
  Users,
  X,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { apiFetch, setAuthToken } from '../lib/api';
import type { User } from '../types';
import { BrandMark } from './BrandMark';
import { TutorialGuide } from './TutorialGuide';

export type AuthScreen = 'welcome' | 'login' | 'register' | 'forgot' | 'reset';

interface AuthViewsProps {
  initialScreen?: AuthScreen;
  initialResetToken?: string;
  onAuthenticated: (
    user: User,
    extras?: {
      justRegistered?: boolean;
      verificationCodePreview?: string;
      verificationTokenPreview?: string;
    }
  ) => void;
}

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

function GoogleIcon() {
  return (
    <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#EA4335"
        d="M12 10.2v3.9h5.5c-.2 1.3-1.5 3.9-5.5 3.9-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.7 3.4 14.6 2.5 12 2.5 6.8 2.5 2.5 6.8 2.5 12s4.3 9.5 9.5 9.5c5.5 0 9.1-3.9 9.1-9.3 0-.6-.1-1.1-.2-1.6H12Z"
      />
    </svg>
  );
}

function FacebookIcon() {
  return (
    <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="#1877F2" aria-hidden="true">
      <path d="M22 12.06C22 6.5 17.52 2 12 2S2 6.5 2 12.06c0 5.02 3.66 9.18 8.44 9.94v-7.03H7.9v-2.91h2.54V9.84c0-2.52 1.5-3.91 3.79-3.91 1.1 0 2.25.2 2.25.2v2.47h-1.27c-1.25 0-1.64.78-1.64 1.58v1.88h2.79l-.45 2.91h-2.34V22c4.78-.76 8.44-4.92 8.44-9.94Z" />
    </svg>
  );
}

export function AuthViews({
  initialScreen = 'welcome',
  initialResetToken = '',
  onAuthenticated,
}: AuthViewsProps) {
  const [screen, setScreen] = useState<AuthScreen>(initialResetToken ? 'reset' : initialScreen);
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [scanImgFailed, setScanImgFailed] = useState(false);
  const [showTermsModal, setShowTermsModal] = useState(false);

  // Shared error / status
  const [error, setError] = useState('');
  const [infoMessage, setInfoMessage] = useState('');
  const [oauthSetupHint, setOauthSetupHint] = useState<{
    message: string;
    callbackUrl?: string;
  } | null>(null);
  const [loading, setLoading] = useState(false);

  // Register state
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [usernameTouched, setUsernameTouched] = useState(false);
  const [email, setEmail] = useState('');
  const [gradeLevel, setGradeLevel] = useState('10.ª Classe');
  const [school, setSchool] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [acceptedTerms, setAcceptedTerms] = useState(false);

  const handleFullNameChange = (value: string) => {
    setFullName(value);
    if (!usernameTouched) {
      const suggested = value
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .trim()
        .toLowerCase()
        .replace(/\s+/g, '_')
        .replace(/[^a-z0-9_.-]/g, '')
        .slice(0, 24);
      setUsername(suggested);
    }
  };

  // Login state
  const [loginIdentifier, setLoginIdentifier] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);

  // Forgot / Reset password state
  const [forgotEmail, setForgotEmail] = useState('');
  const [resetToken, setResetToken] = useState(initialResetToken);
  const [resetPreviewLink, setResetPreviewLink] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');

  // Listen for OAuth popup completion
  useEffect(() => {
    const handler = (event: MessageEvent) => {
      const origin = event.origin;
      if (
        !origin.endsWith('.run.app') &&
        !origin.includes('localhost') &&
        !origin.includes('127.0.0.1')
      ) {
        return;
      }
      if (event.data?.type === 'ESTUDA_OAUTH_SUCCESS' && event.data?.user) {
        if (event.data.token) {
          setAuthToken(event.data.token);
        }
        onAuthenticated(event.data.user as User);
      } else if (event.data?.type === 'ESTUDA_OAUTH_ERROR') {
        setError(event.data.error || 'Falha na autenticação social.');
      }
    };
    window.addEventListener('message', handler);
    return () => window.removeEventListener('message', handler);
  }, [onAuthenticated]);

  const switchScreen = (next: AuthScreen) => {
    setError('');
    setInfoMessage('');
    setOauthSetupHint(null);
    setScreen(next);
  };

  const handleOAuth = async (provider: 'google' | 'facebook') => {
    setError('');
    setOauthSetupHint(null);
    setLoading(true);
    try {
      const { url } = await apiFetch<{ url: string }>(`/api/auth/oauth/${provider}/url`);
      const popup = window.open(url, `estuda_${provider}_oauth`, 'width=540,height=680');
      if (!popup) {
        setError('O teu navegador bloqueou a janela de autenticação. Permite pop-ups e tenta novamente.');
      }
    } catch (err) {
      const typed = err as Error & { payload?: { callbackUrl?: string } };
      if (typed.payload?.callbackUrl) {
        setOauthSetupHint({
          message: typed.message,
          callbackUrl: typed.payload.callbackUrl,
        });
      } else {
        setError(typed.message || 'Não foi possível iniciar a autenticação social.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (fullName.trim().length < 2) {
      setError('Indica o teu nome completo.');
      return;
    }
    if (username.trim().length < 3) {
      setError('O nome de utilizador deve ter pelo menos 3 caracteres.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError('Indica um endereço de email válido.');
      return;
    }
    if (password.length < 6) {
      setError('A palavra-passe deve ter pelo menos 6 caracteres.');
      return;
    }
    if (password !== confirmPassword) {
      setError('As palavras-passe não coincidem.');
      return;
    }
    if (!acceptedTerms) {
      setError('Precisas de aceitar os Termos e Condições e a Política de Privacidade.');
      return;
    }

    setLoading(true);
    try {
      const res = await apiFetch<{
        user: User;
        token: string;
        verificationCodePreview?: string;
        verificationTokenPreview?: string;
      }>('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          fullName,
          username,
          email,
          password,
          confirmPassword,
          gradeLevel,
          school,
          acceptedTerms,
        }),
      });
      setAuthToken(res.token);
      onAuthenticated(res.user, {
        justRegistered: true,
        verificationCodePreview: res.verificationCodePreview,
        verificationTokenPreview: res.verificationTokenPreview,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao criar conta.');
    } finally {
      setLoading(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!loginIdentifier.trim() || !loginPassword) {
      setError('Preenche o email ou utilizador e a palavra-passe.');
      return;
    }
    setLoading(true);
    try {
      const res = await apiFetch<{ user: User; token: string }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          identifier: loginIdentifier,
          password: loginPassword,
        }),
      });
      setAuthToken(res.token);
      onAuthenticated(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao iniciar sessão.');
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfoMessage('');
    if (!forgotEmail.trim()) {
      setError('Indica o teu endereço de email.');
      return;
    }
    setLoading(true);
    try {
      const res = await apiFetch<{
        message: string;
        resetTokenPreview?: string;
        resetLinkPreview?: string;
      }>('/api/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email: forgotEmail }),
      });
      setInfoMessage(res.message);
      if (res.resetTokenPreview) {
        setResetToken(res.resetTokenPreview);
      }
      if (res.resetLinkPreview) {
        setResetPreviewLink(res.resetLinkPreview);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao pedir recuperação.');
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfoMessage('');
    if (newPassword.length < 6) {
      setError('A nova palavra-passe deve ter pelo menos 6 caracteres.');
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setError('As palavras-passe não coincidem.');
      return;
    }
    setLoading(true);
    try {
      const res = await apiFetch<{ message: string }>('/api/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({
          token: resetToken,
          newPassword,
          confirmPassword: confirmNewPassword,
        }),
      });
      setInfoMessage(res.message);
      setNewPassword('');
      setConfirmNewPassword('');
      setTimeout(() => switchScreen('login'), 1200);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao redefinir palavra-passe.');
    } finally {
      setLoading(false);
    }
  };

  const passwordsMismatch =
    confirmPassword.length > 0 && password !== confirmPassword;

  return (
    <div className="min-h-screen bg-[#0A0A0C] text-[#F5F5F7] flex flex-col">
      {/* 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 bg-[#0A0A0C]/90 backdrop-blur-md border-b border-white/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => switchScreen('welcome')}
            className="text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37] rounded-lg"
          >
            <BrandMark />
          </button>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#A1A1AA]">
            <a
              href="#como-funciona"
              onClick={() => screen !== 'welcome' && switchScreen('welcome')}
              className="hover:text-[#F5F5F7] transition-colors whitespace-nowrap shrink-0"
            >
              Como Funciona
            </a>
            <a
              href="#matrizes"
              onClick={() => screen !== 'welcome' && switchScreen('welcome')}
              className="hover:text-[#F5F5F7] transition-colors whitespace-nowrap shrink-0"
            >
              Matrizes IA
            </a>
            <a
              href="#recursos"
              onClick={() => screen !== 'welcome' && switchScreen('welcome')}
              className="hover:text-[#F5F5F7] transition-colors whitespace-nowrap shrink-0"
            >
              Simulador
            </a>
            <a
              href="#tutorial"
              onClick={() => screen !== 'welcome' && switchScreen('welcome')}
              className="hover:text-[#F5F5F7] transition-colors whitespace-nowrap shrink-0"
            >
              Tutorial
            </a>
          </nav>

          <div className="shrink-0">
            <button
              type="button"
              onClick={() => switchScreen(screen === 'login' ? 'register' : 'login')}
              className="px-4 py-2 rounded-lg text-sm font-semibold bg-[#DC2626] hover:bg-[#B91C1C] text-white transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
            >
              {screen === 'login' ? 'Criar conta' : 'Iniciar sessão'}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1">
        <AnimatePresence mode="wait">
          {screen === 'welcome' && (
            <motion.div
              key="welcome"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.2 }}
            >
              {/* Hero Section */}
              <section className="max-w-7xl mx-auto px-4 sm:px-6 pt-10 pb-16 lg:pt-16 lg:pb-24">
                <div className="grid lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
                  <div className="lg:col-span-6 flex flex-col justify-center">
                    <p className="text-sm font-medium text-[#D4AF37] mb-3 tracking-wide">
                      Plataforma Educativa Inteligente
                    </p>
                    <h1 className="font-display text-4xl sm:text-5xl lg:text-[3.5rem] font-bold tracking-tight leading-[1.08] text-[#F5F5F7] [text-wrap:balance]">
                      Bem-vindo ao ESTUDA<span className="text-[#D4AF37]">+</span>
                    </h1>
                    <p className="mt-4 text-xl sm:text-2xl font-display font-medium text-[#D4AF37]">
                      "Estuda melhor. Conquista mais!"
                    </p>
                    <p className="mt-5 text-base sm:text-lg text-[#A1A1AA] leading-relaxed max-w-xl">
                      Envia a matriz da tua prova em texto, fotografia ou PDF. O teu professor
                      particular de Inteligência Artificial analisa exatamente o que vai sair e
                      prepara aulas completas, resumos, exercícios resolvidos, simulados com
                      correção e calendário diário até ao dia do exame.
                    </p>

                    <div className="mt-8 flex flex-wrap items-center gap-4">
                      <button
                        type="button"
                        onClick={() => switchScreen('register')}
                        className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-[#D4AF37] hover:bg-[#E5C158] text-[#0A0A0C] font-semibold text-base transition-colors whitespace-nowrap min-h-[48px]"
                      >
                        Criar conta
                        <ArrowRight className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => switchScreen('login')}
                        className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-[#141418] hover:bg-[#1C1C22] border border-white/15 text-[#F5F5F7] font-semibold text-base transition-colors whitespace-nowrap min-h-[48px]"
                      >
                        Iniciar sessão
                      </button>
                    </div>

                    <div className="mt-8 pt-6 border-t border-white/10 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs sm:text-sm text-[#A1A1AA]">
                      <span>Análise fiel da matriz</span>
                      <span aria-hidden="true">·</span>
                      <span>Escolha múltipla, V/F e desenvolvimento</span>
                      <span aria-hidden="true">·</span>
                      <span>Explicação passo a passo</span>
                    </div>
                  </div>

                  <div className="lg:col-span-6 flex">
                    <div className="relative w-full min-h-[280px] lg:min-h-[440px] rounded-2xl overflow-hidden border border-[#D4AF37]/25 bg-[#121216]">
                      {!heroImgFailed ? (
                        <img
                          src="/assets/aistudio/istockphoto-1334063560-612x612_af7f23dd.jpg"
                          alt="Professora e estudantes a estudar juntos num portátil em sala de aula"
                          referrerPolicy="no-referrer"
                          onError={() => setHeroImgFailed(true)}
                          className="w-full h-full object-cover object-center"
                        />
                      ) : (
                        <div className="w-full h-full flex flex-col items-center justify-center p-8 bg-gradient-to-br from-[#16161B] via-[#0A0A0C] to-[#2B0B0E] text-center">
                          <BookOpen className="w-12 h-12 text-[#D4AF37] mb-3" />
                          <p className="font-display text-lg font-semibold">ESTUDA+ Preparação</p>
                        </div>
                      )}
                      <div className="absolute inset-0 bg-gradient-to-t from-[#0A0A0C] via-[#0A0A0C]/25 to-transparent pointer-events-none" />
                      <div className="absolute bottom-5 left-5 right-5 flex items-end justify-between gap-4">
                        <div>
                          <p className="text-xs text-[#D4AF37] font-medium">
                            Foco total na tua matriz escolar
                          </p>
                          <p className="text-sm sm:text-base font-medium text-[#F5F5F7] mt-0.5">
                            Matemática, Física, Química, Português e todas as tuas disciplinas
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </section>

              {/* How it Works */}
              <section
                id="como-funciona"
                className="border-t border-white/10 bg-[#0E0E12] py-16 lg:py-20"
              >
                <div className="max-w-7xl mx-auto px-4 sm:px-6">
                  <div className="max-w-2xl mb-12">
                    <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#F5F5F7]">
                      Do programa da prova à aprovação sem improvisos
                    </h2>
                    <p className="mt-3 text-[#A1A1AA]">
                      Cada estudante tem uma conta independente onde organiza as suas disciplinas,
                      carrega matrizes reais e acompanha a sua evolução até ao exame.
                    </p>
                  </div>

                  <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
                    {[
                      {
                        num: '01.',
                        title: 'Seleciona as disciplinas',
                        desc: 'Adiciona Matemática, Língua Portuguesa, Física, Química, Biologia, História, Geografia, Inglês ou qualquer outra disciplina manualmente.',
                      },
                      {
                        num: '02.',
                        title: 'Envia a matriz da prova',
                        desc: 'Escreve os temas, envia fotografias da folha do professor ou carrega o PDF oficial. A IA lê apenas os conteúdos reais da matriz.',
                      },
                      {
                        num: '03.',
                        title: 'Estuda cada tema',
                        desc: 'Recebe aulas completas com definições, exemplos práticos, resumos e exercícios resolvidos passo a passo ao teu nível.',
                      },
                      {
                        num: '04.',
                        title: 'Treina com simulados',
                        desc: 'Testa-te com temporizador, escolha múltipla, verdadeiro/falso e desenvolvimento com correção detalhada da IA.',
                      },
                    ].map((step) => (
                      <div
                        key={step.num}
                        className="p-6 rounded-xl bg-[#141418] border border-white/10"
                      >
                        <p className="font-mono text-sm font-semibold text-[#D4AF37] tabular-nums">
                          {step.num}
                        </p>
                        <h3 className="mt-3 font-display text-lg font-semibold text-[#F5F5F7]">
                          {step.title}
                        </h3>
                        <p className="mt-2 text-sm text-[#A1A1AA] leading-relaxed">{step.desc}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </section>

              {/* Matrix Showcase & Capabilities */}
              <section id="matrizes" className="py-16 lg:py-20 max-w-7xl mx-auto px-4 sm:px-6">
                <div className="grid lg:grid-cols-12 gap-10 items-stretch">
                  <div className="lg:col-span-5 flex">
                    <div className="w-full rounded-2xl overflow-hidden border border-white/10 bg-[#141418]">
                      {!scanImgFailed ? (
                        <img
                          src="/src/assets/images/feature_matrix_scan_1796596173729.jpg"
                          alt="Matriz escolar impressa com anotações para análise automática"
                          referrerPolicy="no-referrer"
                          onError={() => setScanImgFailed(true)}
                          className="w-full h-full object-cover min-h-[260px]"
                        />
                      ) : (
                        <div className="w-full h-full min-h-[260px] flex items-center justify-center bg-[#141418]">
                          <FileText className="w-12 h-12 text-[#D4AF37]" />
                        </div>
                      )}
                    </div>
                  </div>

                  <div id="recursos" className="lg:col-span-7 flex flex-col justify-center">
                    <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#F5F5F7]">
                      Rigor absoluto com os temas que realmente saem na tua prova
                    </h2>
                    <p className="mt-3 text-[#A1A1AA] leading-relaxed">
                      Ao contrário de chats genéricos, o ESTUDA+ nunca inventa matéria fora da tua
                      matriz. Toda a preparação é construída sobre o teu programa oficial.
                    </p>

                    <div className="mt-8 grid sm:grid-cols-2 gap-5">
                      <div className="p-5 rounded-xl bg-[#141418] border border-white/10">
                        <div className="flex items-center gap-2.5 text-[#D4AF37] font-semibold text-sm">
                          <Target className="w-4 h-4 shrink-0" />
                          <span>Simulador com Correção IA</span>
                        </div>
                        <p className="mt-2 text-sm text-[#A1A1AA]">
                          Nota de 0 a 20, identificação automática dos tópicos com maior erro e
                          explicação clara do porquê da resposta correta.
                        </p>
                      </div>

                      <div className="p-5 rounded-xl bg-[#141418] border border-white/10">
                        <div className="flex items-center gap-2.5 text-[#DC2626] font-semibold text-sm">
                          <Calendar className="w-4 h-4 shrink-0" />
                          <span>Plano de Preparação Diário</span>
                        </div>
                        <p className="mt-2 text-sm text-[#A1A1AA]">
                          Indica a data da prova e o teu tempo por dia. A IA distribui os temas
                          priorizando o que precisas de rever mais.
                        </p>
                      </div>

                      <div className="sm:col-span-2 p-5 rounded-xl bg-[#141418] border border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div>
                          <div className="flex items-center gap-2.5 text-[#D4AF37] font-semibold text-sm">
                            <Users className="w-4 h-4 shrink-0" />
                            <span>Comentar ao Público (Chat em Tempo Real)</span>
                          </div>
                          <p className="mt-1.5 text-sm text-[#A1A1AA]">
                            Conversa em direto com outros estudantes que entram no ESTUDA+, tira
                            dúvidas por disciplina e partilha resumos na sala pública.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => switchScreen('login')}
                          className="px-4 py-2 rounded-xl bg-[#18181D] hover:bg-[#222229] border border-white/15 text-xs font-semibold text-[#F5F5F7] whitespace-nowrap shrink-0 min-h-[38px]"
                        >
                          Entrar na sala
                        </button>
                      </div>
                    </div>

                    <div className="mt-8">
                      <button
                        type="button"
                        onClick={() => switchScreen('register')}
                        className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#DC2626] hover:bg-[#B91C1C] text-white font-semibold text-sm transition-colors whitespace-nowrap min-h-[44px]"
                      >
                        Criar conta gratuita e começar
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              </section>

              {/* Interactive Tutorial Section */}
              <section
                id="tutorial"
                className="border-t border-white/10 bg-[#0E0E12] py-16 lg:py-20"
              >
                <div className="max-w-7xl mx-auto px-4 sm:px-6">
                  <TutorialGuide
                    mode="public"
                    onPublicAction={() => switchScreen('register')}
                  />
                </div>
              </section>
            </motion.div>
          )}

          {screen !== 'welcome' && (
            <motion.div
              key={screen}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.2 }}
              className="max-w-lg mx-auto px-4 py-10 sm:py-14"
            >
              <div className="rounded-2xl bg-[#121216] border border-white/12 p-6 sm:p-8">
                {/* Form Header */}
                <div className="mb-6">
                  <button
                    type="button"
                    onClick={() => switchScreen('welcome')}
                    className="text-xs font-medium text-[#A1A1AA] hover:text-[#D4AF37] transition-colors mb-3 inline-block"
                  >
                    ← Voltar à página inicial
                  </button>
                  <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#F5F5F7]">
                    {screen === 'register' && 'Criar conta no ESTUDA+'}
                    {screen === 'login' && 'Iniciar sessão'}
                    {screen === 'forgot' && 'Recuperar acesso à conta'}
                    {screen === 'reset' && 'Redefinir palavra-passe'}
                  </h1>
                  <p className="mt-1.5 text-sm text-[#A1A1AA]">
                    {screen === 'register' &&
                      'Preenche os teus dados para guardar disciplinas, matrizes e progresso.'}
                    {screen === 'login' &&
                      'Acede ao teu painel pessoal e continua a tua preparação.'}
                    {screen === 'forgot' &&
                      'Indica o teu email para gerar um link seguro de redefinição.'}
                    {screen === 'reset' &&
                      'Escolhe uma nova palavra-passe segura para a tua conta.'}
                  </p>
                </div>

                {/* Error & Info banners */}
                {error && (
                  <div
                    role="alert"
                    className="mb-5 p-3.5 rounded-xl bg-[#DC2626]/12 border border-[#DC2626]/40 text-sm text-[#FCA5A5]"
                  >
                    {error}
                  </div>
                )}

                {infoMessage && (
                  <div
                    role="status"
                    className="mb-5 p-3.5 rounded-xl bg-[#D4AF37]/12 border border-[#D4AF37]/40 text-sm text-[#FDE68A]"
                  >
                    {infoMessage}
                  </div>
                )}

                {oauthSetupHint && (
                  <div className="mb-5 p-4 rounded-xl bg-[#18181D] border border-[#D4AF37]/35 text-xs text-[#E4E4E7] space-y-2">
                    <p className="font-semibold text-[#D4AF37]">
                      Configuração OAuth necessária no servidor
                    </p>
                    <p>{oauthSetupHint.message}</p>
                    {oauthSetupHint.callbackUrl && (
                      <p className="font-mono text-[11px] bg-[#0A0A0C] p-2 rounded border border-white/10 break-all">
                        Callback URL: {oauthSetupHint.callbackUrl}
                      </p>
                    )}
                    <p className="text-[#A1A1AA]">
                      Enquanto isso, podes criar conta e entrar imediatamente com Email e
                      Palavra-passe abaixo.
                    </p>
                  </div>
                )}

                {/* Social Login Buttons on Register & Login */}
                {(screen === 'register' || screen === 'login') && (
                  <div className="mb-6">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <button
                        type="button"
                        disabled={loading}
                        onClick={() => handleOAuth('google')}
                        className="flex items-center justify-center gap-2.5 px-4 py-2.5 rounded-xl bg-[#18181D] hover:bg-[#222229] border border-white/15 text-sm font-medium text-[#F5F5F7] transition-colors min-h-[44px] whitespace-nowrap disabled:opacity-60"
                      >
                        <GoogleIcon />
                        <span>Continuar com Google</span>
                      </button>
                      <button
                        type="button"
                        disabled={loading}
                        onClick={() => handleOAuth('facebook')}
                        className="flex items-center justify-center gap-2.5 px-4 py-2.5 rounded-xl bg-[#18181D] hover:bg-[#222229] border border-white/15 text-sm font-medium text-[#F5F5F7] transition-colors min-h-[44px] whitespace-nowrap disabled:opacity-60"
                      >
                        <FacebookIcon />
                        <span>Continuar com Facebook</span>
                      </button>
                    </div>
                    <div className="relative my-5 flex items-center">
                      <div className="flex-1 border-t border-white/10" />
                      <span className="px-3 text-xs text-[#71717A]">ou com o teu email</span>
                      <div className="flex-1 border-t border-white/10" />
                    </div>
                  </div>
                )}

                {/* REGISTER FORM */}
                {screen === 'register' && (
                  <form onSubmit={handleRegister} noValidate className="space-y-4">
                    <div>
                      <label className="block text-xs font-medium text-[#D4D4D8] mb-1.5">
                        Nome completo
                      </label>
                      <div className="relative">
                        <UserIcon className="w-4 h-4 text-[#71717A] absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={fullName}
                          onChange={(e) => handleFullNameChange(e.target.value)}
                          placeholder="Ex: Ana Beatriz Silva"
                          className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-[#0A0A0C] border border-white/15 focus:border-[#D4AF37] focus:outline-none text-sm text-[#F5F5F7] min-h-[44px]"
                        />
                      </div>
                    </div>

                    <div className="grid sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-medium text-[#D4D4D8] mb-1.5">
                          Nome de utilizador
                        </label>
                        <input
                          type="text"
                          value={username}
                          onChange={(e) => {
                            setUsernameTouched(true);
                            setUsername(e.target.value);
                          }}
                          placeholder="ex: anabeatriz"
                          className="w-full px-3.5 py-2.5 rounded-xl bg-[#0A0A0C] border border-white/15 focus:border-[#D4AF37] focus:outline-none text-sm text-[#F5F5F7] min-h-[44px]"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-[#D4D4D8] mb-1.5">
                          Classe que frequenta
                        </label>
                        <select
                          value={gradeLevel}
                          onChange={(e) => setGradeLevel(e.target.value)}
                          className="w-full px-3.5 py-2.5 rounded-xl bg-[#0A0A0C] border border-white/15 focus:border-[#D4AF37] focus:outline-none text-sm text-[#F5F5F7] min-h-[44px]"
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
                        Email
                      </label>
                      <div className="relative">
                        <Mail className="w-4 h-4 text-[#71717A] absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          type="email"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="teu.email@exemplo.com"
                          className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-[#0A0A0C] border border-white/15 focus:border-[#D4AF37] focus:outline-none text-sm text-[#F5F5F7] min-h-[44px]"
                        />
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
                        placeholder="Nome da tua escola ou instituição"
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[#0A0A0C] border border-white/15 focus:border-[#D4AF37] focus:outline-none text-sm text-[#F5F5F7] min-h-[44px]"
                      />
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <label className="text-xs font-medium text-[#D4D4D8]">
                          Palavra-passe
                        </label>
                        {password.length > 0 && (
                          <span
                            className={`text-[11px] font-medium ${
                              password.length >= 8
                                ? 'text-emerald-400'
                                : password.length >= 6
                                  ? 'text-[#D4AF37]'
                                  : 'text-[#F87171]'
                            }`}
                          >
                            {password.length >= 8
                              ? 'Segurança forte'
                              : password.length >= 6
                                ? 'Segurança aceitável'
                                : 'Mínimo 6 caracteres'}
                          </span>
                        )}
                      </div>
                      <div className="relative">
                        <Lock className="w-4 h-4 text-[#71717A] absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          type={showPassword ? 'text' : 'password'}
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="Mínimo 6 caracteres"
                          className="w-full pl-10 pr-11 py-2.5 rounded-xl bg-[#0A0A0C] border border-white/15 focus:border-[#D4AF37] focus:outline-none text-sm text-[#F5F5F7] min-h-[44px]"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((v) => !v)}
                          aria-label={
                            showPassword ? 'Ocultar palavra-passe' : 'Mostrar palavra-passe'
                          }
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-[#A1A1AA] hover:text-[#F5F5F7] p-1"
                        >
                          {showPassword ? (
                            <EyeOff className="w-4 h-4" />
                          ) : (
                            <Eye className="w-4 h-4" />
                          )}
                        </button>
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-[#D4D4D8] mb-1.5">
                        Confirmar palavra-passe
                      </label>
                      <div className="relative">
                        <Lock className="w-4 h-4 text-[#71717A] absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          type={showConfirmPassword ? 'text' : 'password'}
                          value={confirmPassword}
                          onChange={(e) => setConfirmPassword(e.target.value)}
                          placeholder="Repete a palavra-passe"
                          className={`w-full pl-10 pr-11 py-2.5 rounded-xl bg-[#0A0A0C] border focus:outline-none text-sm text-[#F5F5F7] min-h-[44px] ${
                            passwordsMismatch
                              ? 'border-[#DC2626]'
                              : 'border-white/15 focus:border-[#D4AF37]'
                          }`}
                        />
                        <button
                          type="button"
                          onClick={() => setShowConfirmPassword((v) => !v)}
                          aria-label={
                            showConfirmPassword
                              ? 'Ocultar confirmação'
                              : 'Mostrar confirmação'
                          }
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-[#A1A1AA] hover:text-[#F5F5F7] p-1"
                        >
                          {showConfirmPassword ? (
                            <EyeOff className="w-4 h-4" />
                          ) : (
                            <Eye className="w-4 h-4" />
                          )}
                        </button>
                      </div>
                      {passwordsMismatch && (
                        <p className="mt-1.5 text-xs text-[#F87171]">
                          As palavras-passe não coincidem.
                        </p>
                      )}
                    </div>

                    <label className="flex items-start gap-3 pt-1 cursor-pointer text-xs text-[#A1A1AA]">
                      <input
                        type="checkbox"
                        checked={acceptedTerms}
                        onChange={(e) => setAcceptedTerms(e.target.checked)}
                        className="mt-0.5 w-4 h-4 rounded accent-[#D4AF37]"
                      />
                      <span>
                        Aceito os{' '}
                        <button
                          type="button"
                          onClick={() => setShowTermsModal(true)}
                          className="text-[#D4AF37] underline hover:text-[#E5C158]"
                        >
                          Termos e Condições e a Política de Privacidade
                        </button>{' '}
                        do ESTUDA+.
                      </span>
                    </label>

                    {error && (
                      <div
                        role="alert"
                        className="p-3 rounded-xl bg-[#DC2626]/12 border border-[#DC2626]/40 text-xs sm:text-sm text-[#FCA5A5]"
                      >
                        {error}
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={loading}
                      className="w-full py-3 px-4 rounded-xl bg-[#D4AF37] hover:bg-[#E5C158] text-[#0A0A0C] font-semibold text-sm transition-colors min-h-[46px] disabled:opacity-60"
                    >
                      {loading ? 'A criar conta...' : 'Criar conta'}
                    </button>

                    <p className="text-center text-xs text-[#A1A1AA] pt-2">
                      Já tens conta?{' '}
                      <button
                        type="button"
                        onClick={() => switchScreen('login')}
                        className="text-[#D4AF37] font-semibold hover:underline"
                      >
                        Iniciar sessão
                      </button>
                    </p>
                  </form>
                )}

                {/* LOGIN FORM */}
                {screen === 'login' && (
                  <form onSubmit={handleLogin} className="space-y-4">
                    <div>
                      <label className="block text-xs font-medium text-[#D4D4D8] mb-1.5">
                        Email ou nome de utilizador
                      </label>
                      <div className="relative">
                        <UserIcon className="w-4 h-4 text-[#71717A] absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          required
                          value={loginIdentifier}
                          onChange={(e) => setLoginIdentifier(e.target.value)}
                          placeholder="email@exemplo.com ou utilizador"
                          className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-[#0A0A0C] border border-white/15 focus:border-[#D4AF37] focus:outline-none text-sm text-[#F5F5F7] min-h-[44px]"
                        />
                      </div>
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <label className="text-xs font-medium text-[#D4D4D8]">Palavra-passe</label>
                        <button
                          type="button"
                          onClick={() => switchScreen('forgot')}
                          className="text-xs text-[#D4AF37] hover:underline"
                        >
                          Esqueci-me da palavra-passe
                        </button>
                      </div>
                      <div className="relative">
                        <Lock className="w-4 h-4 text-[#71717A] absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          type={showLoginPassword ? 'text' : 'password'}
                          required
                          value={loginPassword}
                          onChange={(e) => setLoginPassword(e.target.value)}
                          placeholder="A tua palavra-passe"
                          className="w-full pl-10 pr-11 py-2.5 rounded-xl bg-[#0A0A0C] border border-white/15 focus:border-[#D4AF37] focus:outline-none text-sm text-[#F5F5F7] min-h-[44px]"
                        />
                        <button
                          type="button"
                          onClick={() => setShowLoginPassword((v) => !v)}
                          aria-label={
                            showLoginPassword
                              ? 'Ocultar palavra-passe'
                              : 'Mostrar palavra-passe'
                          }
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-[#A1A1AA] hover:text-[#F5F5F7] p-1"
                        >
                          {showLoginPassword ? (
                            <EyeOff className="w-4 h-4" />
                          ) : (
                            <Eye className="w-4 h-4" />
                          )}
                        </button>
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={loading}
                      className="w-full py-3 px-4 rounded-xl bg-[#DC2626] hover:bg-[#B91C1C] text-white font-semibold text-sm transition-colors min-h-[46px] disabled:opacity-60"
                    >
                      {loading ? 'A entrar...' : 'Entrar no ESTUDA+'}
                    </button>

                    <p className="text-center text-xs text-[#A1A1AA] pt-2">
                      Ainda não tens conta?{' '}
                      <button
                        type="button"
                        onClick={() => switchScreen('register')}
                        className="text-[#D4AF37] font-semibold hover:underline"
                      >
                        Criar conta gratuita
                      </button>
                    </p>
                  </form>
                )}

                {/* FORGOT PASSWORD */}
                {screen === 'forgot' && (
                  <form onSubmit={handleForgotPassword} className="space-y-4">
                    <div>
                      <label className="block text-xs font-medium text-[#D4D4D8] mb-1.5">
                        Email da conta
                      </label>
                      <div className="relative">
                        <Mail className="w-4 h-4 text-[#71717A] absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          type="email"
                          required
                          value={forgotEmail}
                          onChange={(e) => setForgotEmail(e.target.value)}
                          placeholder="teu.email@exemplo.com"
                          className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-[#0A0A0C] border border-white/15 focus:border-[#D4AF37] focus:outline-none text-sm text-[#F5F5F7] min-h-[44px]"
                        />
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={loading}
                      className="w-full py-3 px-4 rounded-xl bg-[#D4AF37] hover:bg-[#E5C158] text-[#0A0A0C] font-semibold text-sm transition-colors min-h-[46px] disabled:opacity-60"
                    >
                      {loading ? 'A gerar link seguro...' : 'Enviar link de recuperação'}
                    </button>

                    {resetPreviewLink && (
                      <div className="p-4 rounded-xl bg-[#18181D] border border-[#D4AF37]/30 space-y-2 text-xs">
                        <p className="font-semibold text-[#D4AF37]">
                          Link de redefinição gerado:
                        </p>
                        <p className="font-mono text-[11px] break-all text-[#A1A1AA]">
                          {resetPreviewLink}
                        </p>
                        <button
                          type="button"
                          onClick={() => switchScreen('reset')}
                          className="inline-flex items-center gap-1.5 text-[#D4AF37] font-semibold hover:underline pt-1"
                        >
                          <KeyRound className="w-3.5 h-3.5" />
                          Avançar para redefinir palavra-passe agora →
                        </button>
                      </div>
                    )}

                    <p className="text-center text-xs text-[#A1A1AA] pt-2">
                      Lembraste-te da palavra-passe?{' '}
                      <button
                        type="button"
                        onClick={() => switchScreen('login')}
                        className="text-[#D4AF37] font-semibold hover:underline"
                      >
                        Iniciar sessão
                      </button>
                    </p>
                  </form>
                )}

                {/* RESET PASSWORD */}
                {screen === 'reset' && (
                  <form onSubmit={handleResetPassword} className="space-y-4">
                    <div>
                      <label className="block text-xs font-medium text-[#D4D4D8] mb-1.5">
                        Código / Token de recuperação
                      </label>
                      <input
                        type="text"
                        required
                        value={resetToken}
                        onChange={(e) => setResetToken(e.target.value)}
                        placeholder="Cola aqui o token do link de recuperação"
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[#0A0A0C] border border-white/15 focus:border-[#D4AF37] focus:outline-none text-xs font-mono text-[#F5F5F7] min-h-[44px]"
                      />
                    </div>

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
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[#0A0A0C] border border-white/15 focus:border-[#D4AF37] focus:outline-none text-sm text-[#F5F5F7] min-h-[44px]"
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
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[#0A0A0C] border border-white/15 focus:border-[#D4AF37] focus:outline-none text-sm text-[#F5F5F7] min-h-[44px]"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={loading}
                      className="w-full py-3 px-4 rounded-xl bg-[#DC2626] hover:bg-[#B91C1C] text-white font-semibold text-sm transition-colors min-h-[46px] disabled:opacity-60"
                    >
                      {loading ? 'A guardar...' : 'Guardar nova palavra-passe'}
                    </button>
                  </form>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-white/10 py-6 px-4 sm:px-6 text-xs text-[#71717A]">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3">
          <span className="font-medium text-[#A1A1AA]">
            ESTUDA+ · Preparação inteligente para provas e exames
          </span>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => setShowTermsModal(true)}
              className="hover:text-[#F5F5F7] transition-colors"
            >
              Termos e Privacidade
            </button>
            <span aria-hidden="true">·</span>
            <span>© {new Date().getFullYear()} ESTUDA+</span>
          </div>
        </div>
      </footer>

      {/* Terms & Privacy Modal */}
      {showTermsModal && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-2xl bg-[#121216] border border-white/15 p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-[#D4AF37] font-semibold">
                <ShieldCheck className="w-5 h-5" />
                <span>Termos e Política de Privacidade</span>
              </div>
              <button
                type="button"
                onClick={() => setShowTermsModal(false)}
                className="p-1.5 text-[#A1A1AA] hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="text-sm text-[#A1A1AA] space-y-3 max-h-[60vh] overflow-y-auto pr-1">
              <p>
                1. <strong className="text-[#F5F5F7]">Privacidade dos teus dados:</strong> A tua
                conta no ESTUDA+ é pessoal e isolada. As tuas palavras-passe são armazenadas com
                encriptação criptográfica irreversível (hash + salt).
              </p>
              <p>
                2. <strong className="text-[#F5F5F7]">Matrizes e documentos:</strong> Os ficheiros,
                fotografias e temas de prova enviados são utilizados exclusivamente para gerar as
                tuas aulas, resumos, simulados e planos de estudo.
              </p>
              <p>
                3. <strong className="text-[#F5F5F7]">Uso educativo responsável:</strong> O ESTUDA+
                funciona como apoio à preparação académica, respeitando sempre os conteúdos da tua
                matriz escolar.
              </p>
            </div>
            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={() => {
                  setAcceptedTerms(true);
                  setShowTermsModal(false);
                }}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#D4AF37] text-[#0A0A0C] font-semibold text-sm"
              >
                <CheckCircle2 className="w-4 h-4" />
                Compreendi e aceito
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
