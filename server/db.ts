import Database from 'better-sqlite3';
import fs from 'fs';
import path from 'path';

const dataDir = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const dbPath = path.join(dataDir, 'estuda_plus.db');
export const db = new Database(dbPath);

db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    full_name TEXT NOT NULL,
    username TEXT NOT NULL UNIQUE,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT,
    grade_level TEXT NOT NULL DEFAULT '10.ª Classe',
    school TEXT DEFAULT '',
    avatar_url TEXT DEFAULT '',
    auth_provider TEXT NOT NULL DEFAULT 'email',
    provider_id TEXT,
    email_verified INTEGER NOT NULL DEFAULT 0,
    accepted_terms_at TEXT NOT NULL,
    onboarding_completed INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS auth_tokens (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    token_hash TEXT NOT NULL,
    code_hash TEXT,
    token_type TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    used_at TEXT,
    created_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS subjects (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    name TEXT NOT NULL,
    color TEXT NOT NULL DEFAULT '#D4AF37',
    exam_date TEXT,
    created_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS matrices (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    subject_id TEXT NOT NULL,
    title TEXT NOT NULL,
    raw_text TEXT NOT NULL DEFAULT '',
    source_type TEXT NOT NULL DEFAULT 'text',
    extracted_topics_json TEXT NOT NULL,
    created_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (subject_id) REFERENCES subjects(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS lessons (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    subject_id TEXT NOT NULL,
    matrix_id TEXT NOT NULL,
    topic_id TEXT NOT NULL,
    topic_title TEXT NOT NULL,
    order_index INTEGER NOT NULL DEFAULT 0,
    content_json TEXT NOT NULL,
    completed INTEGER NOT NULL DEFAULT 0,
    is_favorite INTEGER NOT NULL DEFAULT 0,
    needs_attention INTEGER NOT NULL DEFAULT 0,
    last_studied_at TEXT,
    created_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (subject_id) REFERENCES subjects(id) ON DELETE CASCADE,
    FOREIGN KEY (matrix_id) REFERENCES matrices(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS exams (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    subject_id TEXT NOT NULL,
    matrix_id TEXT NOT NULL,
    title TEXT NOT NULL,
    duration_minutes INTEGER NOT NULL DEFAULT 30,
    questions_json TEXT NOT NULL,
    answers_json TEXT,
    grading_json TEXT,
    score_percent REAL,
    score_20 REAL,
    status TEXT NOT NULL DEFAULT 'in_progress',
    started_at TEXT NOT NULL,
    completed_at TEXT,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (subject_id) REFERENCES subjects(id) ON DELETE CASCADE,
    FOREIGN KEY (matrix_id) REFERENCES matrices(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS study_plans (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    subject_id TEXT NOT NULL,
    matrix_id TEXT NOT NULL,
    exam_date TEXT NOT NULL,
    daily_minutes INTEGER NOT NULL DEFAULT 60,
    schedule_json TEXT NOT NULL,
    created_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (subject_id) REFERENCES subjects(id) ON DELETE CASCADE,
    FOREIGN KEY (matrix_id) REFERENCES matrices(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS tutor_messages (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    subject_id TEXT,
    matrix_id TEXT,
    role TEXT NOT NULL,
    content TEXT NOT NULL,
    created_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS public_messages (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    author_name TEXT NOT NULL,
    author_username TEXT NOT NULL,
    author_grade TEXT NOT NULL DEFAULT '',
    author_avatar TEXT NOT NULL DEFAULT '',
    content TEXT NOT NULL,
    subject_tag TEXT NOT NULL DEFAULT 'Geral',
    reply_to_id TEXT,
    reply_to_author TEXT,
    reply_to_snippet TEXT,
    created_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE INDEX IF NOT EXISTS idx_subjects_user ON subjects(user_id);
  CREATE INDEX IF NOT EXISTS idx_matrices_user ON matrices(user_id);
  CREATE INDEX IF NOT EXISTS idx_lessons_user ON lessons(user_id);
  CREATE INDEX IF NOT EXISTS idx_exams_user ON exams(user_id);
  CREATE INDEX IF NOT EXISTS idx_plans_user ON study_plans(user_id);
  CREATE INDEX IF NOT EXISTS idx_tutor_user ON tutor_messages(user_id);
  CREATE INDEX IF NOT EXISTS idx_public_messages_created ON public_messages(created_at DESC);
`);

export interface UserRow {
  id: string;
  full_name: string;
  username: string;
  email: string;
  password_hash: string | null;
  grade_level: string;
  school: string;
  avatar_url: string;
  auth_provider: string;
  provider_id: string | null;
  email_verified: number;
  accepted_terms_at: string;
  onboarding_completed: number;
  created_at: string;
  updated_at: string;
}

export function sanitizeUser(user: UserRow) {
  return {
    id: user.id,
    fullName: user.full_name,
    username: user.username,
    email: user.email,
    gradeLevel: user.grade_level,
    school: user.school || '',
    avatarUrl: user.avatar_url || '',
    authProvider: user.auth_provider,
    emailVerified: Boolean(user.email_verified),
    onboardingCompleted: Boolean(user.onboarding_completed),
    createdAt: user.created_at,
  };
}
