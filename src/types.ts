export interface User {
  id: string;
  fullName: string;
  username: string;
  email: string;
  gradeLevel: string;
  school: string;
  avatarUrl: string;
  authProvider: string;
  emailVerified: boolean;
  onboardingCompleted: boolean;
  createdAt: string;
}

export interface Subject {
  id: string;
  user_id: string;
  name: string;
  color: string;
  exam_date: string | null;
  created_at: string;
  matrices_count?: number;
  lessons_count?: number;
  completed_lessons_count?: number;
}

export interface MatrixTopic {
  id: string;
  title: string;
  subtopics: string[];
  priority: 'alta' | 'media' | 'normal';
  estimatedMinutes: number;
}

export interface Matrix {
  id: string;
  user_id: string;
  subject_id: string;
  subject_name: string;
  title: string;
  raw_text: string;
  source_type: 'text' | 'image' | 'pdf' | 'mixed';
  topics: MatrixTopic[];
  created_at: string;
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

export interface Lesson {
  id: string;
  user_id: string;
  subject_id: string;
  subject_name?: string;
  matrix_id: string;
  topic_id: string;
  topic_title: string;
  order_index: number;
  content: LessonContent;
  completed: boolean;
  is_favorite: boolean;
  needs_attention: boolean;
  last_studied_at: string | null;
  created_at: string;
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

export interface ExamGrading {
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
}

export interface Exam {
  id: string;
  user_id: string;
  subject_id: string;
  subject_name: string;
  matrix_id: string;
  matrix_title: string;
  title: string;
  duration_minutes: number;
  questions: ExamQuestion[];
  answers: Record<string, string | number | null> | null;
  grading: ExamGrading | null;
  score_percent: number | null;
  score_20: number | null;
  status: 'in_progress' | 'completed';
  started_at: string;
  completed_at: string | null;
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

export interface StudyPlan {
  id: string;
  subject_id: string;
  subject_name: string;
  matrix_id: string;
  matrix_title?: string;
  exam_date: string;
  daily_minutes: number;
  schedule: StudyPlanDay[];
  created_at: string;
}

export interface TutorMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  created_at: string;
}

export interface DashboardData {
  summary: {
    subjectsCount: number;
    matricesCount: number;
    totalTopicsCount: number;
    completedLessonsCount: number;
    favoritesCount: number;
    progressPercent: number;
    averageScore20: number | null;
    examsCompletedCount: number;
  };
  subjects: Subject[];
  recentExams: Array<{
    id: string;
    title: string;
    score20: number;
    scorePercent: number;
    completedAt: string;
    subjectName: string;
  }>;
  attentionTopics: Array<{
    lessonId: string;
    matrixId: string;
    topicId: string;
    topicTitle: string;
    subjectName: string;
  }>;
}

export interface PublicChatMessage {
  id: string;
  userId: string;
  authorName: string;
  authorUsername: string;
  authorGrade: string;
  authorAvatar: string;
  content: string;
  subjectTag: string;
  replyToId: string | null;
  replyToAuthor: string | null;
  replyToSnippet: string | null;
  createdAt: string;
}

export interface OnlineChatUser {
  userId: string;
  fullName: string;
  username: string;
  gradeLevel: string;
  avatarUrl: string;
}
