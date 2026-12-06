import React, { useCallback, useEffect, useState } from 'react';
import {
  BookOpen,
  Calendar,
  ClipboardCheck,
  FileSpreadsheet,
  HelpCircle,
  LayoutDashboard,
  LogOut,
  MessageSquare,
  User as UserIcon,
  Users,
} from 'lucide-react';
import { apiFetch, setAuthToken } from '../lib/api';
import type {
  DashboardData,
  Exam,
  Lesson,
  Matrix,
  StudyPlan,
  Subject,
  User,
} from '../types';
import { BrandMark, StudentAvatar } from './BrandMark';
import { TutorialGuide } from './TutorialGuide';
import { ExamSimulatorPanel } from './workspace/ExamSimulatorPanel';
import { OverviewPanel, type WorkspaceTab } from './workspace/OverviewPanel';
import { ProfileSettingsPanel } from './workspace/ProfileSettingsPanel';
import { StudyModePanel } from './workspace/StudyModePanel';
import { StudyPlanPanel } from './workspace/StudyPlanPanel';
import { SubjectsMatricesPanel } from './workspace/SubjectsMatricesPanel';
import { TutorChatPanel } from './workspace/TutorChatPanel';
import { PublicChatPanel } from './workspace/PublicChatPanel';

interface DashboardShellProps {
  user: User;
  onUserUpdated: (user: User) => void;
  onLoggedOut: () => void;
}

const NAV_ITEMS: Array<{
  id: WorkspaceTab;
  label: string;
  mobileLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'overview', label: 'Painel Geral', mobileLabel: 'Painel', icon: LayoutDashboard },
  { id: 'matrices', label: 'Disciplinas e Matrizes', mobileLabel: 'Matrizes', icon: FileSpreadsheet },
  { id: 'study', label: 'Modo de Estudo', mobileLabel: 'Estudar', icon: BookOpen },
  { id: 'simulator', label: 'Simulador de Provas', mobileLabel: 'Provas', icon: ClipboardCheck },
  { id: 'plan', label: 'Plano de Preparação', mobileLabel: 'Plano', icon: Calendar },
  { id: 'tutor', label: 'Assistente IA', mobileLabel: 'IA', icon: MessageSquare },
  { id: 'public_chat', label: 'Comentar ao Público', mobileLabel: 'Público', icon: Users },
  { id: 'tutorial', label: 'Tutorial e Guia', mobileLabel: 'Guia', icon: HelpCircle },
  { id: 'profile', label: 'Perfil e Segurança', mobileLabel: 'Perfil', icon: UserIcon },
];

export function DashboardShell({
  user,
  onUserUpdated,
  onLoggedOut,
}: DashboardShellProps) {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('overview');
  const [studyMatrixId, setStudyMatrixId] = useState<string | undefined>(undefined);
  const [studyTopicId, setStudyTopicId] = useState<string | undefined>(undefined);

  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [matrices, setMatrices] = useState<Matrix[]>([]);
  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [exams, setExams] = useState<Exam[]>([]);
  const [plans, setPlans] = useState<StudyPlan[]>([]);
  const [loading, setLoading] = useState(true);

  const refreshAll = useCallback(async () => {
    try {
      const [dashRes, subjRes, matRes, lesRes, examRes, planRes] = await Promise.all([
        apiFetch<DashboardData>('/api/dashboard'),
        apiFetch<{ subjects: Subject[] }>('/api/subjects'),
        apiFetch<{ matrices: Matrix[] }>('/api/matrices'),
        apiFetch<{ lessons: Lesson[] }>('/api/lessons'),
        apiFetch<{ exams: Exam[] }>('/api/exams'),
        apiFetch<{ plans: StudyPlan[] }>('/api/study-plans'),
      ]);
      setDashboard(dashRes);
      setSubjects(subjRes.subjects);
      setMatrices(matRes.matrices);
      setLessons(lesRes.lessons);
      setExams(examRes.exams);
      setPlans(planRes.plans);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshAll();
  }, [refreshAll, user.onboardingCompleted]);

  const handleNavigate = (
    tab: WorkspaceTab,
    context?: { matrixId?: string; topicId?: string }
  ) => {
    if (context?.matrixId) setStudyMatrixId(context.matrixId);
    if (context?.topicId) setStudyTopicId(context.topicId);
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleLogout = async () => {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } finally {
      setAuthToken(null);
      onLoggedOut();
    }
  };

  return (
    <div className="min-h-screen bg-[#0A0A0C] text-[#F5F5F7] flex flex-col lg:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 border-r border-white/10 bg-[#0E0E12] sticky top-0 h-screen">
        <div className="p-5 border-b border-white/10">
          <button
            type="button"
            onClick={() => handleNavigate('overview')}
            className="text-left focus-visible:outline-none"
          >
            <BrandMark />
          </button>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavigate(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#D4AF37]/15 text-[#D4AF37] border border-[#D4AF37]/30'
                    : 'text-[#A1A1AA] hover:text-[#F5F5F7] hover:bg-white/[0.04] border border-transparent'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-white/10 space-y-3">
          <button
            type="button"
            onClick={() => handleNavigate('profile')}
            className="w-full flex items-center gap-3 p-2 rounded-xl hover:bg-white/[0.04] text-left transition-colors"
          >
            <StudentAvatar name={user.fullName} avatarUrl={user.avatarUrl} size="sm" />
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#F5F5F7] truncate">{user.fullName}</p>
              <p className="text-[11px] text-[#A1A1AA] truncate">{user.gradeLevel}</p>
            </div>
          </button>

          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl bg-[#18181D] hover:bg-[#DC2626]/15 border border-white/10 hover:border-[#DC2626]/40 text-xs font-medium text-[#D4D4D8] hover:text-[#FCA5A5] transition-colors min-h-[38px]"
          >
            <LogOut className="w-3.5 h-3.5" />
            Terminar sessão
          </button>
        </div>
      </aside>

      {/* Mobile Header (compact <= 48px) */}
      <header className="lg:hidden sticky top-0 z-30 h-12 px-4 bg-[#0E0E12]/95 backdrop-blur border-b border-white/10 flex items-center justify-between">
        <button type="button" onClick={() => handleNavigate('overview')}>
          <BrandMark size="sm" />
        </button>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => handleNavigate('public_chat')}
            aria-label="Abrir Comentar ao Público"
            className={`px-2.5 py-1 rounded-lg text-xs font-medium inline-flex items-center gap-1 border ${
              activeTab === 'public_chat'
                ? 'bg-[#D4AF37]/15 border-[#D4AF37] text-[#D4AF37]'
                : 'border-white/10 text-[#A1A1AA]'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>Público</span>
          </button>
          <button
            type="button"
            onClick={() => handleNavigate('tutorial')}
            aria-label="Abrir Tutorial"
            className={`px-2.5 py-1 rounded-lg text-xs font-medium inline-flex items-center gap-1 border ${
              activeTab === 'tutorial'
                ? 'bg-[#D4AF37]/15 border-[#D4AF37] text-[#D4AF37]'
                : 'border-white/10 text-[#A1A1AA]'
            }`}
          >
            <HelpCircle className="w-3.5 h-3.5" />
            <span>Guia</span>
          </button>
          <button
            type="button"
            onClick={() => handleNavigate('profile')}
            aria-label="Abrir perfil"
          >
            <StudentAvatar name={user.fullName} avatarUrl={user.avatarUrl} size="sm" />
          </button>
          <button
            type="button"
            onClick={handleLogout}
            aria-label="Terminar sessão"
            className="p-2 text-[#A1A1AA] hover:text-[#FCA5A5]"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 min-w-0 px-4 sm:px-6 lg:px-10 py-6 sm:py-8 pb-24 lg:pb-10">
        <div className="max-w-6xl mx-auto">
          {activeTab === 'overview' && (
            <OverviewPanel
              user={user}
              dashboard={dashboard}
              loading={loading}
              onNavigate={handleNavigate}
              onUserUpdated={onUserUpdated}
            />
          )}
          {activeTab === 'matrices' && (
            <SubjectsMatricesPanel
              subjects={subjects}
              matrices={matrices}
              onRefresh={refreshAll}
              onNavigate={handleNavigate}
            />
          )}
          {activeTab === 'study' && (
            <StudyModePanel
              matrices={matrices}
              lessons={lessons}
              initialMatrixId={studyMatrixId}
              initialTopicId={studyTopicId}
              onRefresh={refreshAll}
            />
          )}
          {activeTab === 'simulator' && (
            <ExamSimulatorPanel
              matrices={matrices}
              exams={exams}
              initialMatrixId={studyMatrixId}
              onRefresh={refreshAll}
            />
          )}
          {activeTab === 'plan' && (
            <StudyPlanPanel
              matrices={matrices}
              plans={plans}
              initialMatrixId={studyMatrixId}
              onRefresh={refreshAll}
            />
          )}
          {activeTab === 'tutor' && (
            <TutorChatPanel user={user} subjects={subjects} matrices={matrices} />
          )}
          {activeTab === 'public_chat' && (
            <PublicChatPanel user={user} subjects={subjects} />
          )}
          {activeTab === 'tutorial' && (
            <TutorialGuide mode="workspace" onWorkspaceNavigate={handleNavigate} />
          )}
          {activeTab === 'profile' && (
            <ProfileSettingsPanel user={user} onUserUpdated={onUserUpdated} />
          )}
        </div>
      </main>

      {/* Mobile Thumb Bottom Bar (compact 56px, <= 15% cap combined with header) */}
      <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-30 h-14 bg-[#0E0E12]/95 backdrop-blur border-t border-white/10 grid grid-cols-6">
        {NAV_ITEMS.slice(0, 6).map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNavigate(item.id)}
              className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors ${
                active ? 'text-[#D4AF37]' : 'text-[#A1A1AA]'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span className="truncate max-w-[54px]">{item.mobileLabel}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
