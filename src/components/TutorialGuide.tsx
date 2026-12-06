import React, { useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  FileSpreadsheet,
  GraduationCap,
  HelpCircle,
  MessageSquare,
  UserCheck,
  Users,
} from 'lucide-react';
import type { WorkspaceTab } from './workspace/OverviewPanel';

interface TutorialStep {
  id: string;
  number: string;
  title: string;
  shortTitle: string;
  icon: React.ComponentType<{ className?: string }>;
  summary: string;
  howToSteps: string[];
  tip: string;
  targetTab?: WorkspaceTab;
  actionLabel?: string;
}

const TUTORIAL_STEPS: TutorialStep[] = [
  {
    id: 'account',
    number: '01.',
    title: 'Criar conta, verificar email e gerir o perfil',
    shortTitle: 'Conta e Acesso',
    icon: UserCheck,
    summary:
      'Cada estudante tem uma conta própria e segura onde ficam guardadas todas as suas disciplinas, matrizes, notas de simulados e progresso.',
    howToSteps: [
      'Clica em "Criar conta" na página inicial e preenche Nome completo, Nome de utilizador, Email, Classe e Escola (opcional).',
      'Aceita os Termos e Condições e confirma o teu email usando o código de 6 dígitos apresentado na configuração inicial.',
      'Também podes entrar com Google ou Facebook (quando configurados) ou recuperar a palavra-passe clicando em "Esqueci-me da palavra-passe".',
    ],
    tip: 'Podes atualizar a tua foto de perfil, escola e classe a qualquer momento na secção Perfil e Segurança.',
    targetTab: 'profile',
    actionLabel: 'Ver meu Perfil',
  },
  {
    id: 'subjects',
    number: '02.',
    title: 'Selecionar e adicionar as tuas disciplinas',
    shortTitle: 'Disciplinas',
    icon: GraduationCap,
    summary:
      'Organiza todas as matérias que estás a estudar neste ano letivo antes de enviares os programas das provas.',
    howToSteps: [
      'Logo após criares conta, escolhe rapidamente entre Matemática, Língua Portuguesa, Física, Química, Biologia, História, Geografia e Inglês.',
      'Se precisares de outra disciplina (ex: Filosofia, Economia, Desenho), escreve o nome no campo manual e clica em "Adicionar".',
      'No painel "Disciplinas e Matrizes", podes adicionar novas disciplinas ou remover as que já não precisas.',
    ],
    tip: 'Clica numa disciplina para selecioná-la antes de enviares uma nova matriz de prova.',
    targetTab: 'matrices',
    actionLabel: 'Gerir Disciplinas',
  },
  {
    id: 'matrices',
    number: '03.',
    title: 'Enviar a matriz da prova (Texto, Foto ou PDF)',
    shortTitle: 'Matrizes IA',
    icon: FileSpreadsheet,
    summary:
      'A matriz é a base de tudo no ESTUDA+. A IA lê o que vai realmente sair na prova e nunca inventa temas que não enviaste.',
    howToSteps: [
      'Seleciona a disciplina e dá um título opcional à prova (ex: "Teste 2.º Trimestre").',
      'Escreve os temas e subtemas na caixa de texto OU anexa até 4 fotografias da folha do professor ou documentos PDF.',
      'Clica em "Analisar Matriz e Extrair Conteúdos". Em segundos, a IA organiza a lista exata de temas, subtemas e tempo estimado de estudo.',
    ],
    tip: 'Quanto mais nítida for a foto da matriz (ou mais claros os subtemas escritos), mais precisas serão as aulas e os simulados.',
    targetTab: 'matrices',
    actionLabel: 'Carregar Matriz',
  },
  {
    id: 'study',
    number: '04.',
    title: 'Estudar no Modo de Estudo completo',
    shortTitle: 'Modo de Estudo',
    icon: BookOpen,
    summary:
      'Cada tema extraído da tua matriz transforma-se numa aula particular completa adaptada à tua classe.',
    howToSteps: [
      'Abre "Modo de Estudo" e escolhe a matriz e o tema na lista lateral.',
      'Lê a explicação organizada em português simples, consulta as definições-chave, analisa os exemplos práticos e revê o resumo rápido.',
      'Pratica com os exercícios resolvidos passo a passo e responde às perguntas rápidas de verificação no final da aula.',
      'Usa os botões no topo da aula para marcar como "Concluída", guardar nos "Favoritos" ou sinalizar "Preciso rever".',
    ],
    tip: 'Usa os filtros (Todos, Favoritos, Concluídos, Para rever) para encontrares rapidamente o que queres estudar antes do exame.',
    targetTab: 'study',
    actionLabel: 'Abrir Modo de Estudo',
  },
  {
    id: 'simulator',
    number: '05.',
    title: 'Treinar no Simulador de Provas com correção IA',
    shortTitle: 'Simulador',
    icon: ClipboardCheck,
    summary:
      'Testa os teus conhecimentos em condições reais de exame com cronómetro e correção detalhada.',
    howToSteps: [
      'Vai a "Simulador de Provas", escolhe a matriz e define o número de questões (5, 8, 10 ou 12).',
      'Responde às perguntas de Escolha Múltipla, Verdadeiro ou Falso e Desenvolvimento enquanto acompanhas o temporizador.',
      'Clica em "Entregar Prova". A IA corrige automaticamente todas as questões, calcula a nota final de 0 a 20 valores e explica cada erro passo a passo.',
    ],
    tip: 'Os temas em que errares são automaticamente assinalados no teu Painel Geral em "Temas que precisam de mais atenção".',
    targetTab: 'simulator',
    actionLabel: 'Abrir Simulador',
  },
  {
    id: 'plan',
    number: '06.',
    title: 'Criar o Plano de Preparação até à data da prova',
    shortTitle: 'Plano de Estudo',
    icon: Calendar,
    summary:
      'Organiza a tua rotina diária automaticamente sem acumular matéria na véspera do exame.',
    howToSteps: [
      'Entra em "Plano de Preparação", seleciona a matriz, escolhe a data da prova no calendário e indica quantos minutos tens por dia.',
      'A IA gera um cronograma diário dando prioridade aos temas marcados para revisão e às aulas ainda não concluídas.',
      'Marca cada dia como concluído à medida que vais cumprindo as tarefas.',
    ],
    tip: 'Atualiza o teu plano sempre que terminares um simulado para incluir os novos temas prioritários.',
    targetTab: 'plan',
    actionLabel: 'Criar Plano',
  },
  {
    id: 'tutor',
    number: '07.',
    title: 'Tirar dúvidas com o Assistente IA',
    shortTitle: 'Assistente IA',
    icon: MessageSquare,
    summary:
      'Um professor particular disponível a qualquer hora para explicar dúvidas passo a passo em português simples.',
    howToSteps: [
      'Abre "Assistente IA" e seleciona a disciplina e a matriz que estás a estudar.',
      'Escreve a tua dúvida (ex: "Não percebi como calcular as raízes" ou "Resolve este exercício comigo passo a passo").',
      'O assistente responde tendo em conta a tua classe e respeitando exatamente os conteúdos da tua matriz.',
    ],
    tip: 'Se perguntares sobre algo que não está na tua matriz, o assistente avisa-te para não perderes foco do que realmente sai na prova.',
    targetTab: 'tutor',
    actionLabel: 'Falar com Assistente IA',
  },
  {
    id: 'public_chat',
    number: '08.',
    title: 'Conversar com colegas em Comentar ao Público',
    shortTitle: 'Comentar ao Público',
    icon: Users,
    summary:
      'Uma sala pública em tempo real onde vários estudantes do ESTUDA+ conversam, respondem a dúvidas e partilham dicas de estudo.',
    howToSteps: [
      'Acede a "Comentar ao Público" no menu principal para veres quem está ligado na sala naquele momento.',
      'Seleciona a disciplina relacionada (ou "Geral") e envia comentários ou dúvidas visíveis em direto para todos os participantes.',
      'Clica em "Responder" em qualquer mensagem para citar um colega, ou filtra a conversa por disciplina.',
    ],
    tip: 'Podes apagar os teus próprios comentários a qualquer momento através do ícone de reciclagem na tua mensagem.',
    targetTab: 'public_chat',
    actionLabel: 'Abrir Comentar ao Público',
  },
];

interface TutorialGuideProps {
  mode: 'public' | 'workspace';
  onPublicAction?: () => void;
  onWorkspaceNavigate?: (tab: WorkspaceTab) => void;
}

export function TutorialGuide({
  mode,
  onPublicAction,
  onWorkspaceNavigate,
}: TutorialGuideProps) {
  const [activeId, setActiveId] = useState<string>(TUTORIAL_STEPS[0].id);
  const current = TUTORIAL_STEPS.find((s) => s.id === activeId) || TUTORIAL_STEPS[0];
  const Icon = current.icon;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#D4AF37] mb-1.5">
            <HelpCircle className="w-4 h-4" />
            <span>Tutorial Completo ESTUDA+</span>
          </div>
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#F5F5F7]">
            Como utilizar todas as funcionalidades passo a passo
          </h2>
          <p className="mt-1.5 text-sm text-[#A1A1AA] max-w-2xl">
            Seleciona qualquer etapa abaixo para aprenderes exatamente como tirar o máximo
            proveito da plataforma na preparação para as tuas provas.
          </p>
        </div>
      </div>

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Step Selector */}
        <div className="lg:col-span-4 grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-1 gap-2">
          {TUTORIAL_STEPS.map((step) => {
            const StepIcon = step.icon;
            const active = step.id === current.id;
            return (
              <button
                key={step.id}
                type="button"
                onClick={() => setActiveId(step.id)}
                className={`p-3 rounded-xl border text-left transition-colors flex items-center gap-3 min-h-[48px] ${
                  active
                    ? 'bg-[#D4AF37]/15 border-[#D4AF37] text-[#F5F5F7]'
                    : 'bg-[#121216] border-white/10 text-[#A1A1AA] hover:text-[#F5F5F7] hover:border-white/25'
                }`}
              >
                <StepIcon
                  className={`w-4 h-4 shrink-0 ${active ? 'text-[#D4AF37]' : 'text-[#71717A]'}`}
                />
                <div className="min-w-0">
                  <span className="font-mono text-[11px] text-[#D4AF37] block">
                    {step.number}
                  </span>
                  <span className="text-xs font-semibold block truncate">
                    {step.shortTitle}
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        {/* Selected Step Detail */}
        <div className="lg:col-span-8 p-6 sm:p-8 rounded-2xl bg-[#121216] border border-white/10 space-y-6">
          <div className="flex items-start gap-4 pb-5 border-b border-white/10">
            <div className="w-11 h-11 rounded-xl bg-[#D4AF37]/15 border border-[#D4AF37]/30 flex items-center justify-center shrink-0 text-[#D4AF37]">
              <Icon className="w-5 h-5" />
            </div>
            <div>
              <p className="font-mono text-xs font-semibold text-[#D4AF37]">
                Passo {current.number}
              </p>
              <h3 className="font-display text-xl sm:text-2xl font-bold text-[#F5F5F7] mt-0.5">
                {current.title}
              </h3>
              <p className="mt-2 text-sm text-[#A1A1AA] leading-relaxed">{current.summary}</p>
            </div>
          </div>

          <div className="space-y-3">
            <p className="text-xs font-semibold text-[#D4AF37] uppercase tracking-wider">
              Como fazer:
            </p>
            <ol className="space-y-3">
              {current.howToSteps.map((line, i) => (
                <li
                  key={i}
                  className="flex items-start gap-3 p-3.5 rounded-xl bg-[#18181D] border border-white/5 text-sm text-[#E4E4E7] leading-relaxed"
                >
                  <span className="font-mono text-xs font-bold text-[#D4AF37] bg-[#0A0A0C] border border-[#D4AF37]/30 w-6 h-6 rounded-lg flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                    {i + 1}
                  </span>
                  <span>{line}</span>
                </li>
              ))}
            </ol>
          </div>

          <div className="p-4 rounded-xl bg-[#0A0A0C] border border-[#D4AF37]/25 flex items-start gap-3 text-xs sm:text-sm text-[#D4D4D8]">
            <CheckCircle2 className="w-4 h-4 text-[#D4AF37] shrink-0 mt-0.5" />
            <div>
              <strong className="text-[#D4AF37]">Dica prática: </strong>
              {current.tip}
            </div>
          </div>

          <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              {TUTORIAL_STEPS.findIndex((s) => s.id === current.id) > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    const idx = TUTORIAL_STEPS.findIndex((s) => s.id === current.id);
                    setActiveId(TUTORIAL_STEPS[idx - 1].id);
                  }}
                  className="px-4 py-2 rounded-xl bg-[#18181D] hover:bg-[#222229] border border-white/10 text-xs font-semibold text-[#F5F5F7] min-h-[40px]"
                >
                  ← Passo anterior
                </button>
              )}
              {TUTORIAL_STEPS.findIndex((s) => s.id === current.id) <
                TUTORIAL_STEPS.length - 1 && (
                <button
                  type="button"
                  onClick={() => {
                    const idx = TUTORIAL_STEPS.findIndex((s) => s.id === current.id);
                    setActiveId(TUTORIAL_STEPS[idx + 1].id);
                  }}
                  className="px-4 py-2 rounded-xl bg-[#18181D] hover:bg-[#222229] border border-white/10 text-xs font-semibold text-[#F5F5F7] min-h-[40px]"
                >
                  Próximo passo →
                </button>
              )}
            </div>

            {mode === 'workspace' && current.targetTab && onWorkspaceNavigate && (
              <button
                type="button"
                onClick={() => onWorkspaceNavigate(current.targetTab!)}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#DC2626] hover:bg-[#B91C1C] text-white text-xs font-semibold min-h-[42px]"
              >
                {current.actionLabel || 'Abrir ferramenta'}
                <ArrowRight className="w-4 h-4" />
              </button>
            )}

            {mode === 'public' && onPublicAction && (
              <button
                type="button"
                onClick={onPublicAction}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#D4AF37] hover:bg-[#E5C158] text-[#0A0A0C] text-xs font-semibold min-h-[42px]"
              >
                Experimentar criando conta
                <ArrowRight className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
