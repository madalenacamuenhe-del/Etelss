import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

function getClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('GEMINI_API_KEY não configurada no servidor.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

const PRIMARY_MODEL = 'gemini-4-hydrogen';
const FALLBACK_MODEL = 'gemini-3.1-flash-lite';

export class GeminiServiceError extends Error {
  status: number;
  constructor(message: string, status = 500) {
    super(message);
    this.status = status;
  }
}

function isTransientOrQuotaError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return (
    msg.includes('503') ||
    msg.includes('UNAVAILABLE') ||
    msg.includes('429') ||
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('high demand') ||
    msg.includes('DEADLINE_EXCEEDED') ||
    msg.includes('fetch failed')
  );
}

function detectStatus(err: unknown): number {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED')) return 429;
  if (msg.includes('503') || msg.includes('UNAVAILABLE') || msg.includes('high demand')) return 503;
  if (msg.includes('API_KEY_INVALID') || msg.includes('PERMISSION_DENIED')) return 403;
  return 500;
}

export function formatGeminiError(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes('GEMINI_API_KEY')) {
    return 'A chave da API Gemini não está configurada no servidor (Settings > Secrets).';
  }
  if (msg.includes('503') || msg.includes('UNAVAILABLE') || msg.includes('high demand')) {
    return 'O serviço de IA está com elevada procura momentânea. Por favor, aguarda uns segundos e tenta novamente.';
  }
  if (msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED')) {
    return 'Limite temporário de pedidos de IA atingido. Aguarda alguns segundos e tenta novamente (ou verifica o limite/chave em Settings > Secrets).';
  }
  if (msg.includes('API_KEY_INVALID') || msg.includes('PERMISSION_DENIED')) {
    return 'A chave da API Gemini é inválida ou não tem permissão. Verifica em Settings > Secrets.';
  }
  return msg || 'Ocorreu um erro ao comunicar com a IA. Tenta novamente.';
}

async function runWithModelFallback<T>(
  fn: (model: string, useThinking: boolean) => Promise<T>
): Promise<T> {
  const models: Array<{ model: string; useThinking: boolean; retries: number }> = [
    { model: PRIMARY_MODEL, useThinking: true, retries: 2 },
    { model: FALLBACK_MODEL, useThinking: false, retries: 2 },
  ];

  let lastErr: unknown;
  for (let mIdx = 0; mIdx < models.length; mIdx++) {
    const { model, useThinking, retries } = models[mIdx];
    for (let attempt = 0; attempt <= retries; attempt++) {
      try {
        return await fn(model, useThinking);
      } catch (err) {
        lastErr = err;
        if (!isTransientOrQuotaError(err)) {
          throw new GeminiServiceError(formatGeminiError(err), detectStatus(err));
        }
        if (attempt < retries) {
          const delayMs = 900 * Math.pow(2, attempt) + Math.floor(Math.random() * 300);
          await new Promise((resolve) => setTimeout(resolve, delayMs));
        }
      }
    }
    console.warn(`Model ${model} exhausted retries; switching fallback if available.`);
  }
  throw new GeminiServiceError(formatGeminiError(lastErr), detectStatus(lastErr));
}

export interface MatrixTopic {
  id: string;
  title: string;
  subtopics: string[];
  priority: 'alta' | 'media' | 'normal';
  estimatedMinutes: number;
}

export interface LessonContent {
  explanation: string;
  keyDefinitions: Array<{ term: string; definition: string }>;
  practicalExamples: Array<{ title: string; problem: string; solution: string }>;
  summaryPoints: string[];
  solvedExercises: Array<{ question: string; steps: string[]; finalAnswer: string }>;
  quickCheckQuestions: Array<{
    id: string;
    question: string;
    options: string[];
    correctIndex: number;
    explanation: string;
  }>;
}

export interface ExamQuestion {
  id: string;
  type: 'multiple_choice' | 'true_false' | 'development';
  topicTitle: string;
  prompt: string;
  options: string[];
  correctIndex: number | null;
  expectedKeyPoints: string;
  points: number;
  explanation: string;
}

export interface StudyPlanDay {
  date: string;
  dayLabel: string;
  focusTopics: Array<{
    topicId: string;
    topicTitle: string;
    priority: string;
    activity: string;
    durationMinutes: number;
  }>;
  completed: boolean;
}

export async function analyzeMatrixWithAI(params: {
  subjectName: string;
  gradeLevel: string;
  rawText: string;
  attachments?: Array<{ mimeType: string; data: string }>;
}): Promise<{ title: string; overview: string; topics: MatrixTopic[] }> {
  const ai = getClient();

  const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];
  if (params.attachments && params.attachments.length > 0) {
    for (const att of params.attachments) {
      parts.push({
        inlineData: {
          mimeType: att.mimeType,
          data: att.data,
        },
      });
    }
  }

  parts.push({
    text: `Disciplina: ${params.subjectName}
Nível/Classe do estudante: ${params.gradeLevel}
Texto/Observações da matriz enviadas pelo estudante:
${params.rawText || '(Sem texto adicional; analisa os ficheiros/imagens anexados.)'}

Extrai todos os temas e subtemas que constam EXPLICITAMENTE nesta matriz de prova.`,
  });

  const response = await runWithModelFallback((model, useThinking) =>
    ai.models.generateContent({
      model,
      contents: { parts },
      config: {
        ...(useThinking ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } } : {}),
        systemInstruction: `És um especialista pedagógico da plataforma ESTUDA+.
REGRA ABSOLUTA: Nunca inventes temas ou subtemas que não estejam presentes nos dados enviados pelo estudante (texto, imagem ou PDF).
Extrai apenas os conteúdos reais da matriz enviada, organizando-os em temas claros e subtemas fiéis ao documento.
Responde sempre em Português claro e rigoroso.`,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: {
              type: Type.STRING,
              description: 'Título curto da matriz ou prova (ex: Matriz 2.º Trimestre - Funções).',
            },
            overview: {
              type: Type.STRING,
              description: 'Resumo objetivo de 2 frases sobre os conteúdos abrangidos na matriz.',
            },
            topics: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  id: { type: Type.STRING },
                  title: { type: Type.STRING },
                  subtopics: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                  },
                  priority: {
                    type: Type.STRING,
                    description: 'alta, media, ou normal',
                  },
                  estimatedMinutes: { type: Type.INTEGER },
                },
                required: ['id', 'title', 'subtopics', 'priority', 'estimatedMinutes'],
              },
            },
          },
          required: ['title', 'overview', 'topics'],
        },
      },
    })
  );

  const parsed = JSON.parse((response.text ?? '{}').trim()) as {
    title?: string;
    overview?: string;
    topics?: MatrixTopic[];
  };

  const topics = (parsed.topics || []).map((t, idx) => ({
    id: t.id || `topic_${idx + 1}`,
    title: t.title,
    subtopics: Array.isArray(t.subtopics) ? t.subtopics : [],
    priority: (['alta', 'media', 'normal'].includes(t.priority) ? t.priority : 'media') as
      | 'alta'
      | 'media'
      | 'normal',
    estimatedMinutes: Number(t.estimatedMinutes) || 35,
  }));

  return {
    title: parsed.title || `Matriz de ${params.subjectName}`,
    overview: parsed.overview || 'Conteúdos extraídos diretamente da matriz enviada.',
    topics,
  };
}

export async function generateLessonWithAI(params: {
  subjectName: string;
  gradeLevel: string;
  matrixTitle: string;
  topic: MatrixTopic;
  allMatrixTopics: MatrixTopic[];
}): Promise<LessonContent> {
  const ai = getClient();

  const allowedList = params.allMatrixTopics
    .map((t) => `- ${t.title}: ${t.subtopics.join(', ')}`)
    .join('\n');

  const response = await runWithModelFallback((model, useThinking) =>
    ai.models.generateContent({
      model,
      contents: `Disciplina: ${params.subjectName}
Nível escolar: ${params.gradeLevel}
Matriz: ${params.matrixTitle}

Tema da aula a criar AGORA: ${params.topic.title}
Subtemas específicos da matriz para este tema: ${params.topic.subtopics.join(', ') || 'Conforme tema principal'}

Lista completa de temas autorizados pela matriz do aluno:
${allowedList}

Cria uma aula completa, clara, didática e motivadora para este tema.`,
      config: {
        ...(useThinking ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } } : {}),
        systemInstruction: `És um professor particular da plataforma ESTUDA+.
Ensina em português simples, organizado e adaptado ao nível escolar do estudante (${params.gradeLevel}).
REGRA CRÍTICA: Respeita rigorosamente os conteúdos da matriz fornecida. Não digas que outros temas externos fazem parte da matriz.
Inclui explicação detalhada (com parágrafos claros), 3 a 5 definições-chave, 2 exemplos práticos, 4 a 6 pontos de resumo rápido, 2 exercícios resolvidos passo a passo e 3 perguntas de verificação imediata (4 opções).`,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            explanation: { type: Type.STRING },
            keyDefinitions: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  term: { type: Type.STRING },
                  definition: { type: Type.STRING },
                },
                required: ['term', 'definition'],
              },
            },
            practicalExamples: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  problem: { type: Type.STRING },
                  solution: { type: Type.STRING },
                },
                required: ['title', 'problem', 'solution'],
              },
            },
            summaryPoints: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            solvedExercises: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  question: { type: Type.STRING },
                  steps: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                  },
                  finalAnswer: { type: Type.STRING },
                },
                required: ['question', 'steps', 'finalAnswer'],
              },
            },
            quickCheckQuestions: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  id: { type: Type.STRING },
                  question: { type: Type.STRING },
                  options: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                  },
                  correctIndex: { type: Type.INTEGER },
                  explanation: { type: Type.STRING },
                },
                required: ['id', 'question', 'options', 'correctIndex', 'explanation'],
              },
            },
          },
          required: [
            'explanation',
            'keyDefinitions',
            'practicalExamples',
            'summaryPoints',
            'solvedExercises',
            'quickCheckQuestions',
          ],
        },
      },
    })
  );

  const parsed = JSON.parse((response.text ?? '{}').trim()) as LessonContent;
  return parsed;
}

export async function generateExamWithAI(params: {
  subjectName: string;
  gradeLevel: string;
  matrixTitle: string;
  topics: MatrixTopic[];
  questionCount: number;
}): Promise<{ title: string; durationMinutes: number; questions: ExamQuestion[] }> {
  const ai = getClient();
  const count = Math.min(Math.max(params.questionCount || 8, 5), 15);
  const topicsText = params.topics
    .map((t) => `- ${t.title} (${t.subtopics.join(', ')})`)
    .join('\n');

  const response = await runWithModelFallback((model, useThinking) =>
    ai.models.generateContent({
      model,
      contents: `Disciplina: ${params.subjectName}
Nível escolar: ${params.gradeLevel}
Matriz: ${params.matrixTitle}
Temas autorizados da matriz:
${topicsText}

Cria um simulado realista semelhante a uma prova escolar oficial com exatamente ${count} perguntas mistas:
- Cerca de 50% de escolha múltipla ("multiple_choice", 4 opções A/B/C/D, correctIndex 0..3)
- Cerca de 25% de verdadeiro ou falso ("true_false", options exatamente ["Verdadeiro", "Falso"], correctIndex 0 ou 1)
- Cerca de 25% de desenvolvimento / resposta aberta ("development", options [], correctIndex null, expectedKeyPoints detalhando o critério de correção)

Todas as perguntas devem somar exatamente 20 valores (points).`,
      config: {
        ...(useThinking ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } } : {}),
        systemInstruction: `És um examinador pedagógico da plataforma ESTUDA+.
Gera simulados escolares rigorosos em Português.
REGRA INVIOLÁVEL: Todas as questões devem basear-se exclusivamente nos temas da matriz do estudante. Nunca cobres matéria fora da matriz.`,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            durationMinutes: { type: Type.INTEGER },
            questions: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  id: { type: Type.STRING },
                  type: {
                    type: Type.STRING,
                    description: 'multiple_choice, true_false, ou development',
                  },
                  topicTitle: { type: Type.STRING },
                  prompt: { type: Type.STRING },
                  options: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                  },
                  correctIndex: { type: Type.INTEGER, nullable: true },
                  expectedKeyPoints: { type: Type.STRING },
                  points: { type: Type.NUMBER },
                  explanation: { type: Type.STRING },
                },
                required: [
                  'id',
                  'type',
                  'topicTitle',
                  'prompt',
                  'options',
                  'expectedKeyPoints',
                  'points',
                  'explanation',
                ],
              },
            },
          },
          required: ['title', 'durationMinutes', 'questions'],
        },
      },
    })
  );

  const parsed = JSON.parse((response.text ?? '{}').trim()) as {
    title?: string;
    durationMinutes?: number;
    questions?: ExamQuestion[];
  };

  const questions = (parsed.questions || []).map((q, idx) => ({
    ...q,
    id: q.id || `q_${idx + 1}`,
    options: Array.isArray(q.options) ? q.options : [],
    correctIndex: typeof q.correctIndex === 'number' ? q.correctIndex : null,
    points: Number(q.points) || Number((20 / Math.max(count, 1)).toFixed(2)),
  }));

  return {
    title: parsed.title || `Simulado de ${params.subjectName}`,
    durationMinutes: Number(parsed.durationMinutes) || Math.max(20, count * 4),
    questions,
  };
}

export async function gradeExamWithAI(params: {
  subjectName: string;
  gradeLevel: string;
  questions: ExamQuestion[];
  answers: Record<string, string | number | null>;
}): Promise<{
  totalPoints: number;
  maxPoints: number;
  score20: number;
  scorePercent: number;
  overallFeedback: string;
  weakTopics: string[];
  questionResults: Array<{
    questionId: string;
    topicTitle: string;
    isCorrect: boolean;
    earnedPoints: number;
    maxPoints: number;
    feedback: string;
    correctAnswerSummary: string;
  }>;
}> {
  const autoResults: Array<{
    questionId: string;
    topicTitle: string;
    isCorrect: boolean;
    earnedPoints: number;
    maxPoints: number;
    feedback: string;
    correctAnswerSummary: string;
  }> = [];

  const devQuestions: Array<{ question: ExamQuestion; studentAnswer: string }> = [];

  for (const q of params.questions) {
    const ans = params.answers[q.id];
    if (q.type === 'multiple_choice' || q.type === 'true_false') {
      const selectedIdx = typeof ans === 'number' ? ans : Number(ans);
      const isValidSelection =
        !Number.isNaN(selectedIdx) && ans !== null && ans !== undefined && ans !== '';
      const isCorrect =
        isValidSelection && q.correctIndex !== null && selectedIdx === q.correctIndex;
      const correctLabel =
        q.correctIndex !== null && q.options[q.correctIndex]
          ? q.options[q.correctIndex]
          : q.expectedKeyPoints;
      autoResults.push({
        questionId: q.id,
        topicTitle: q.topicTitle,
        isCorrect,
        earnedPoints: isCorrect ? q.points : 0,
        maxPoints: q.points,
        feedback: isCorrect ? `Correto! ${q.explanation}` : `Resposta incorreta. ${q.explanation}`,
        correctAnswerSummary: correctLabel,
      });
    } else {
      devQuestions.push({
        question: q,
        studentAnswer: typeof ans === 'string' ? ans.trim() : '',
      });
    }
  }

  let devResults: Array<{
    questionId: string;
    earnedPoints: number;
    isCorrect: boolean;
    feedback: string;
    correctAnswerSummary: string;
  }> = [];

  if (devQuestions.length > 0) {
    const ai = getClient();
    const payloadText = devQuestions
      .map(
        ({ question, studentAnswer }) => `ID: ${question.id}
Tema: ${question.topicTitle}
Pontuação máxima: ${question.points}
Enunciado: ${question.prompt}
Critérios esperados: ${question.expectedKeyPoints}
Resposta do estudante: ${studentAnswer || '(Em branco)'}`
      )
      .join('\n\n---\n\n');

    const response = await runWithModelFallback((model, useThinking) =>
      ai.models.generateContent({
        model,
        contents: `Disciplina: ${params.subjectName} (${params.gradeLevel})
Corrige as seguintes perguntas de desenvolvimento do estudante, atribuindo pontuação justa de 0 até à pontuação máxima de cada questão, explicando eventuais erros e ensinando a resposta modelo:\n\n${payloadText}`,
        config: {
          ...(useThinking ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } } : {}),
          systemInstruction: `És um professor corretor paciente e justo da plataforma ESTUDA+.
Explica sempre os erros do estudante e ensina como construir a resposta correta em português claro.`,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                questionId: { type: Type.STRING },
                earnedPoints: { type: Type.NUMBER },
                isCorrect: { type: Type.BOOLEAN },
                feedback: { type: Type.STRING },
                correctAnswerSummary: { type: Type.STRING },
              },
              required: [
                'questionId',
                'earnedPoints',
                'isCorrect',
                'feedback',
                'correctAnswerSummary',
              ],
            },
          },
        },
      })
    );

    devResults = JSON.parse((response.text ?? '[]').trim());
  }

  const allResults = params.questions.map((q) => {
    const auto = autoResults.find((r) => r.questionId === q.id);
    if (auto) return auto;
    const dev = devResults.find((r) => r.questionId === q.id);
    if (dev) {
      const clamped = Math.min(Math.max(Number(dev.earnedPoints) || 0, 0), q.points);
      return {
        questionId: q.id,
        topicTitle: q.topicTitle,
        isCorrect: Boolean(dev.isCorrect) || clamped >= q.points * 0.6,
        earnedPoints: Number(clamped.toFixed(2)),
        maxPoints: q.points,
        feedback: dev.feedback,
        correctAnswerSummary: dev.correctAnswerSummary,
      };
    }
    return {
      questionId: q.id,
      topicTitle: q.topicTitle,
      isCorrect: false,
      earnedPoints: 0,
      maxPoints: q.points,
      feedback: q.explanation,
      correctAnswerSummary: q.expectedKeyPoints,
    };
  });

  const totalPoints = Number(allResults.reduce((acc, r) => acc + r.earnedPoints, 0).toFixed(2));
  const maxPoints =
    Number(allResults.reduce((acc, r) => acc + r.maxPoints, 0).toFixed(2)) || 20;
  const scorePercent = Number(((totalPoints / maxPoints) * 100).toFixed(1));
  const score20 = Number(((totalPoints / maxPoints) * 20).toFixed(1));

  const weakTopicSet = new Set<string>();
  for (const r of allResults) {
    if (!r.isCorrect) weakTopicSet.add(r.topicTitle);
  }
  const weakTopics = Array.from(weakTopicSet);

  const overallFeedback =
    scorePercent >= 80
      ? 'Excelente desempenho! Demonstras domínio sólido da matriz.'
      : scorePercent >= 50
        ? 'Bom trabalho! Já dominas a base, mas vale a pena rever os temas assinalados.'
        : 'Precisas de reforçar os conteúdos da matriz antes da prova. Revê as aulas e tenta outro simulado!';

  return {
    totalPoints,
    maxPoints,
    score20,
    scorePercent,
    overallFeedback,
    weakTopics,
    questionResults: allResults,
  };
}

export async function generateStudyPlanWithAI(params: {
  subjectName: string;
  gradeLevel: string;
  examDate: string;
  todayDate: string;
  dailyMinutes: number;
  topics: Array<MatrixTopic & { completed: boolean; needsAttention: boolean }>;
}): Promise<StudyPlanDay[]> {
  const ai = getClient();

  const topicsList = params.topics
    .map(
      (t) =>
        `- [${t.id}] ${t.title} | Prioridade: ${t.priority} | Concluído: ${
          t.completed ? 'Sim' : 'Não'
        } | Precisa atenção: ${t.needsAttention ? 'SIM (PRIORITÁRIO)' : 'Não'} | Subtemas: ${t.subtopics.join(', ')}`
    )
    .join('\n');

  const response = await runWithModelFallback((model, useThinking) =>
    ai.models.generateContent({
      model,
      contents: `Disciplina: ${params.subjectName} (${params.gradeLevel})
Data de hoje: ${params.todayDate}
Data da prova: ${params.examDate}
Tempo diário disponível: ${params.dailyMinutes} minutos
Temas da matriz:
${topicsList}

Cria um calendário de preparação realista entre ${params.todayDate} e ${params.examDate} (máximo 14 blocos/dias organizados se a data for muito distante, distribuindo até à véspera da prova).
Dá prioridade máxima aos temas marcados como "Precisa atenção" e não concluídos. Inclui revisão final e simulado na reta final.`,
      config: {
        ...(useThinking ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } } : {}),
        systemInstruction: `És um orientador pedagógico da ESTUDA+. Distribui exclusivamente os temas reais da matriz do estudante ao longo dos dias até à prova.`,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              date: { type: Type.STRING, description: 'Formato YYYY-MM-DD' },
              dayLabel: { type: Type.STRING, description: 'Ex: Dia 1 · Revisão Prioritária' },
              focusTopics: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    topicId: { type: Type.STRING },
                    topicTitle: { type: Type.STRING },
                    priority: { type: Type.STRING },
                    activity: { type: Type.STRING },
                    durationMinutes: { type: Type.INTEGER },
                  },
                  required: ['topicId', 'topicTitle', 'priority', 'activity', 'durationMinutes'],
                },
              },
            },
            required: ['date', 'dayLabel', 'focusTopics'],
          },
        },
      },
    })
  );

  const parsed = JSON.parse((response.text ?? '[]').trim()) as Array<
    Omit<StudyPlanDay, 'completed'>
  >;
  return parsed.map((d) => ({ ...d, completed: false }));
}

export async function tutorChatWithAI(params: {
  studentName: string;
  gradeLevel: string;
  subjectName: string;
  matrixTitle: string;
  topics: MatrixTopic[];
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
  userMessage: string;
}): Promise<string> {
  const ai = getClient();

  const matrixContext =
    params.topics.length > 0
      ? params.topics.map((t) => `• ${t.title}: ${t.subtopics.join(', ')}`).join('\n')
      : '(Nenhuma matriz selecionada ainda — responde com base na disciplina indicada e lembra o estudante que pode carregar a matriz para preparação exata.)';

  const historyText = params.history
    .slice(-10)
    .map((m) => `${m.role === 'user' ? 'Estudante' : 'Professor ESTUDA+'}: ${m.content}`)
    .join('\n');

  const response = await runWithModelFallback((model, useThinking) =>
    ai.models.generateContent({
      model,
      contents: `Histórico recente da conversa:
${historyText || '(Início da conversa)'}

Nova pergunta do estudante (${params.studentName}, ${params.gradeLevel}):
${params.userMessage}`,
      config: {
        ...(useThinking ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } } : {}),
        systemInstruction: `És o Assistente Professor Particular do ESTUDA+.
Estudante: ${params.studentName} | Nível: ${params.gradeLevel}
Disciplina atual: ${params.subjectName}
Matriz selecionada: ${params.matrixTitle}
Conteúdos exatos da matriz:
${matrixContext}

Regras pedagógicas:
1. Responde sempre em português simples, claro e encorajador.
2. Ensina passo a passo, adaptado ao nível escolar (${params.gradeLevel}).
3. Respeita estritamente a matriz enviada pelo estudante. Nunca afirmes que um tema fora da lista faz parte da matriz da prova. Se o estudante perguntar por algo que não está na matriz, avisa-o educadamente que esse conteúdo não consta na matriz carregada, mas podes esclarecer se desejar.`,
      },
    })
  );

  return (
    response.text ?? 'Não consegui gerar uma resposta neste momento. Tenta novamente.'
  ).trim();
}
