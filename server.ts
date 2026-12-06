import 'dotenv/config';
import crypto from 'crypto';
import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import {
  clearSessionCookie,
  getAppBaseUrl,
  hashPassword,
  hashToken,
  requireAuth,
  setSessionCookie,
  signOAuthState,
  signSessionToken,
  verifyOAuthState,
  verifyPassword,
  type AuthenticatedRequest,
} from './server/auth.ts';
import { db, sanitizeUser, type UserRow } from './server/db.ts';
import {
  analyzeMatrixWithAI,
  GeminiServiceError,
  generateExamWithAI,
  generateLessonWithAI,
  generateStudyPlanWithAI,
  gradeExamWithAI,
  tutorChatWithAI,
  type ExamQuestion,
  type MatrixTopic,
  type StudyPlanDay,
} from './server/gemini.ts';
import { attachPublicChatWebSocket, registerPublicChatRoutes } from './server/publicChat.ts';

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '15mb' }));

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
]);

function nowIso(): string {
  return new Date().toISOString();
}

function sendGeminiError(res: express.Response, err: unknown, fallback: string): void {
  const status = err instanceof GeminiServiceError ? err.status : 500;
  const message = err instanceof Error ? err.message : fallback;
  res.status(status).json({ error: message });
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function renderOAuthPopupHtml(payload: Record<string, unknown>, message: string): string {
  const safeJson = JSON.stringify(payload).replace(/</g, '\\u003c');
  return `<!doctype html>
<html lang="pt">
  <head>
    <meta charset="UTF-8" />
    <title>ESTUDA+ Autenticação</title>
    <style>
      body { background: #0A0A0C; color: #F5F5F7; font-family: system-ui, sans-serif; display: flex; align-items: center; justify-content: center; height: 100vh; margin: 0; }
      .box { border: 1px solid rgba(212,175,55,0.3); padding: 24px 32px; border-radius: 12px; text-align: center; max-width: 360px; }
      h1 { font-size: 18px; margin: 0 0 8px; color: #D4AF37; }
      p { font-size: 14px; color: #A1A1AA; margin: 0; }
    </style>
  </head>
  <body>
    <div class="box">
      <h1>ESTUDA+</h1>
      <p>${escapeHtml(message)}</p>
    </div>
    <script>
      (function () {
        var data = ${safeJson};
        if (window.opener) {
          window.opener.postMessage(data, '*');
          setTimeout(function () { window.close(); }, 300);
        } else {
          window.location.href = '/';
        }
      })();
    </script>
  </body>
</html>`;
}

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'estuda-plus' });
});

// ==================== AUTH ROUTES ====================

app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
  res.json({ user: sanitizeUser(req.user!) });
});

app.post('/api/auth/register', (req, res) => {
  const {
    fullName,
    username,
    email,
    password,
    confirmPassword,
    gradeLevel,
    school,
    acceptedTerms,
  } = req.body as {
    fullName?: string;
    username?: string;
    email?: string;
    password?: string;
    confirmPassword?: string;
    gradeLevel?: string;
    school?: string;
    acceptedTerms?: boolean;
  };

  const cleanName = (fullName || '').trim();
  const cleanUsername = (username || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '_')
    .replace(/[^a-z0-9_.-]/g, '');
  const cleanEmail = (email || '').trim().toLowerCase();
  const cleanGrade = (gradeLevel || '').trim() || '10.ª Classe';
  const cleanSchool = (school || '').trim().slice(0, 120);

  if (cleanName.length < 2 || cleanName.length > 100) {
    res.status(400).json({ error: 'Indica o teu nome completo (2 a 100 caracteres).' });
    return;
  }
  if (cleanUsername.length < 3 || cleanUsername.length > 32) {
    res.status(400).json({
      error: 'O nome de utilizador deve ter entre 3 e 32 caracteres (letras, números ou _).',
    });
    return;
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    res.status(400).json({ error: 'Indica um endereço de email válido.' });
    return;
  }
  if (!password || password.length < 6) {
    res.status(400).json({ error: 'A palavra-passe deve ter pelo menos 6 caracteres.' });
    return;
  }
  if (password !== confirmPassword) {
    res.status(400).json({ error: 'As palavras-passe não coincidem.' });
    return;
  }
  if (!acceptedTerms) {
    res.status(400).json({
      error: 'Deves aceitar os Termos e Condições e a Política de Privacidade.',
    });
    return;
  }

  const existingEmail = db.prepare('SELECT id FROM users WHERE email = ?').get(cleanEmail);
  if (existingEmail) {
    res.status(409).json({ error: 'Já existe uma conta registada com este email.' });
    return;
  }
  const existingUsername = db
    .prepare('SELECT id FROM users WHERE username = ?')
    .get(cleanUsername);
  if (existingUsername) {
    res.status(409).json({ error: 'Este nome de utilizador já está a ser utilizado.' });
    return;
  }

  const userId = crypto.randomUUID();
  const timestamp = nowIso();
  const passwordHash = hashPassword(password);

  db.prepare(
    `INSERT INTO users (
      id, full_name, username, email, password_hash, grade_level, school,
      avatar_url, auth_provider, email_verified, accepted_terms_at,
      onboarding_completed, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, '', 'email', 0, ?, 0, ?, ?)`
  ).run(
    userId,
    cleanName,
    cleanUsername,
    cleanEmail,
    passwordHash,
    cleanGrade,
    cleanSchool,
    timestamp,
    timestamp,
    timestamp
  );

  // Create email verification token + 6-character code
  const rawToken = crypto.randomBytes(24).toString('hex');
  const rawCode = crypto.randomInt(100000, 999999).toString();
  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();

  db.prepare(
    `INSERT INTO auth_tokens (id, user_id, token_hash, code_hash, token_type, expires_at, created_at)
     VALUES (?, ?, ?, ?, 'verify_email', ?, ?)`
  ).run(
    crypto.randomUUID(),
    userId,
    hashToken(rawToken),
    hashToken(rawCode),
    expiresAt,
    timestamp
  );

  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as UserRow;
  const sessionToken = signSessionToken(userId);
  setSessionCookie(req, res, sessionToken);

  res.status(201).json({
    message: 'Conta criada com sucesso! Bem-vindo ao ESTUDA+.',
    user: sanitizeUser(user),
    token: sessionToken,
    verificationCodePreview: rawCode,
    verificationTokenPreview: rawToken,
  });
});

app.post('/api/auth/login', (req, res) => {
  const { identifier, password } = req.body as {
    identifier?: string;
    password?: string;
  };
  const cleanIdentifier = (identifier || '').trim().toLowerCase();
  if (!cleanIdentifier || !password) {
    res.status(400).json({ error: 'Preenche o email/utilizador e a palavra-passe.' });
    return;
  }

  const user = db
    .prepare('SELECT * FROM users WHERE email = ? OR username = ?')
    .get(cleanIdentifier, cleanIdentifier) as UserRow | undefined;

  if (!user || !user.password_hash || !verifyPassword(password, user.password_hash)) {
    res.status(401).json({ error: 'Credenciais inválidas. Verifica os teus dados.' });
    return;
  }

  const token = signSessionToken(user.id);
  setSessionCookie(req, res, token);

  res.json({
    user: sanitizeUser(user),
    token,
  });
});

app.post('/api/auth/logout', (req, res) => {
  clearSessionCookie(req, res);
  res.json({ ok: true });
});

app.post('/api/auth/verify-email', (req, res) => {
  const { email, code, token } = req.body as {
    email?: string;
    code?: string;
    token?: string;
  };

  let tokenRow:
    | { id: string; user_id: string; expires_at: string; used_at: string | null }
    | undefined;

  if (token) {
    tokenRow = db
      .prepare(
        `SELECT id, user_id, expires_at, used_at FROM auth_tokens
         WHERE token_hash = ? AND token_type = 'verify_email'
         ORDER BY created_at DESC LIMIT 1`
      )
      .get(hashToken(token.trim())) as typeof tokenRow;
  } else if (email && code) {
    const user = db
      .prepare('SELECT id FROM users WHERE email = ?')
      .get(email.trim().toLowerCase()) as { id: string } | undefined;
    if (user) {
      tokenRow = db
        .prepare(
          `SELECT id, user_id, expires_at, used_at FROM auth_tokens
           WHERE user_id = ? AND code_hash = ? AND token_type = 'verify_email'
           ORDER BY created_at DESC LIMIT 1`
        )
        .get(user.id, hashToken(code.trim())) as typeof tokenRow;
    }
  }

  if (!tokenRow || tokenRow.used_at || new Date(tokenRow.expires_at).getTime() < Date.now()) {
    res.status(400).json({ error: 'Código ou link de verificação inválido ou expirado.' });
    return;
  }

  const now = nowIso();
  db.prepare('UPDATE auth_tokens SET used_at = ? WHERE id = ?').run(now, tokenRow.id);
  db.prepare('UPDATE users SET email_verified = 1, updated_at = ? WHERE id = ?').run(
    now,
    tokenRow.user_id
  );

  const updatedUser = db
    .prepare('SELECT * FROM users WHERE id = ?')
    .get(tokenRow.user_id) as UserRow;

  res.json({
    message: 'Email verificado com sucesso!',
    user: sanitizeUser(updatedUser),
  });
});

app.post('/api/auth/resend-verification', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = req.user!;
  if (user.email_verified) {
    res.json({ message: 'O teu email já está verificado.' });
    return;
  }

  const rawToken = crypto.randomBytes(24).toString('hex');
  const rawCode = crypto.randomInt(100000, 999999).toString();
  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
  const timestamp = nowIso();

  db.prepare(
    `INSERT INTO auth_tokens (id, user_id, token_hash, code_hash, token_type, expires_at, created_at)
     VALUES (?, ?, ?, ?, 'verify_email', ?, ?)`
  ).run(
    crypto.randomUUID(),
    user.id,
    hashToken(rawToken),
    hashToken(rawCode),
    expiresAt,
    timestamp
  );

  res.json({
    message: 'Novo código de verificação gerado.',
    verificationCodePreview: rawCode,
    verificationTokenPreview: rawToken,
  });
});

app.post('/api/auth/forgot-password', (req, res) => {
  const { email } = req.body as { email?: string };
  const cleanEmail = (email || '').trim().toLowerCase();
  if (!cleanEmail) {
    res.status(400).json({ error: 'Indica o email associado à tua conta.' });
    return;
  }

  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(cleanEmail) as
    | UserRow
    | undefined;

  if (!user) {
    // Avoid user enumeration while returning clear guidance
    res.json({
      message:
        'Se existir uma conta associada a este email, gerámos um link seguro de redefinição.',
    });
    return;
  }

  const rawToken = crypto.randomBytes(24).toString('hex');
  const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();
  const timestamp = nowIso();

  db.prepare(
    `INSERT INTO auth_tokens (id, user_id, token_hash, token_type, expires_at, created_at)
     VALUES (?, ?, ?, 'reset_password', ?, ?)`
  ).run(crypto.randomUUID(), user.id, hashToken(rawToken), expiresAt, timestamp);

  const baseUrl = getAppBaseUrl(req);
  const resetLink = `${baseUrl}/?resetToken=${rawToken}`;

  res.json({
    message: 'Link de recuperação gerado com validade de 15 minutos.',
    resetTokenPreview: rawToken,
    resetLinkPreview: resetLink,
  });
});

app.post('/api/auth/reset-password', (req, res) => {
  const { token, newPassword, confirmPassword } = req.body as {
    token?: string;
    newPassword?: string;
    confirmPassword?: string;
  };

  if (!token || !newPassword || newPassword.length < 6) {
    res.status(400).json({
      error: 'Indica o token de recuperação e uma nova palavra-passe com mínimo de 6 caracteres.',
    });
    return;
  }
  if (newPassword !== confirmPassword) {
    res.status(400).json({ error: 'As palavras-passe não coincidem.' });
    return;
  }

  const tokenRow = db
    .prepare(
      `SELECT id, user_id, expires_at, used_at FROM auth_tokens
       WHERE token_hash = ? AND token_type = 'reset_password'
       ORDER BY created_at DESC LIMIT 1`
    )
    .get(hashToken(token.trim())) as
    | { id: string; user_id: string; expires_at: string; used_at: string | null }
    | undefined;

  if (!tokenRow || tokenRow.used_at || new Date(tokenRow.expires_at).getTime() < Date.now()) {
    res.status(400).json({ error: 'Link ou token de recuperação inválido ou expirado.' });
    return;
  }

  const now = nowIso();
  const newHash = hashPassword(newPassword);
  db.prepare('UPDATE auth_tokens SET used_at = ? WHERE id = ?').run(now, tokenRow.id);
  db.prepare('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?').run(
    newHash,
    now,
    tokenRow.user_id
  );

  res.json({ message: 'Palavra-passe redefinida com sucesso! Já podes iniciar sessão.' });
});

app.post('/api/auth/change-password', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = req.user!;
  const { currentPassword, newPassword, confirmPassword } = req.body as {
    currentPassword?: string;
    newPassword?: string;
    confirmPassword?: string;
  };

  if (user.password_hash) {
    if (!currentPassword || !verifyPassword(currentPassword, user.password_hash)) {
      res.status(401).json({ error: 'A palavra-passe atual está incorreta.' });
      return;
    }
  }
  if (!newPassword || newPassword.length < 6) {
    res.status(400).json({ error: 'A nova palavra-passe deve ter pelo menos 6 caracteres.' });
    return;
  }
  if (newPassword !== confirmPassword) {
    res.status(400).json({ error: 'As palavras-passe não coincidem.' });
    return;
  }

  db.prepare('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?').run(
    hashPassword(newPassword),
    nowIso(),
    user.id
  );
  res.json({ message: 'Palavra-passe atualizada com sucesso.' });
});

app.patch('/api/auth/profile', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = req.user!;
  const { fullName, gradeLevel, school, avatarUrl, onboardingCompleted } = req.body as {
    fullName?: string;
    gradeLevel?: string;
    school?: string;
    avatarUrl?: string;
    onboardingCompleted?: boolean;
  };

  const nextName =
    typeof fullName === 'string' && fullName.trim().length >= 2
      ? fullName.trim().slice(0, 100)
      : user.full_name;
  const nextGrade =
    typeof gradeLevel === 'string' && gradeLevel.trim()
      ? gradeLevel.trim().slice(0, 40)
      : user.grade_level;
  const nextSchool =
    typeof school === 'string' ? school.trim().slice(0, 120) : user.school;
  const nextAvatar =
    typeof avatarUrl === 'string' &&
    (avatarUrl === '' ||
      avatarUrl.startsWith('https://') ||
      avatarUrl.startsWith('data:image/'))
      ? avatarUrl.slice(0, 500000)
      : user.avatar_url;
  const nextOnboarding =
    typeof onboardingCompleted === 'boolean'
      ? onboardingCompleted
        ? 1
        : 0
      : user.onboarding_completed;

  db.prepare(
    `UPDATE users SET full_name = ?, grade_level = ?, school = ?, avatar_url = ?, onboarding_completed = ?, updated_at = ?
     WHERE id = ?`
  ).run(nextName, nextGrade, nextSchool, nextAvatar, nextOnboarding, nowIso(), user.id);

  const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id) as UserRow;
  res.json({ user: sanitizeUser(updated) });
});

// ==================== OAUTH ROUTES (GOOGLE & FACEBOOK) ====================

app.get('/api/auth/oauth/config', (req, res) => {
  const base = getAppBaseUrl(req);
  res.json({
    googleConfigured: Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET),
    facebookConfigured: Boolean(process.env.FACEBOOK_APP_ID && process.env.FACEBOOK_APP_SECRET),
    googleCallbackUrl: `${base}/api/auth/oauth/google/callback`,
    facebookCallbackUrl: `${base}/api/auth/oauth/facebook/callback`,
  });
});

app.get('/api/auth/oauth/google/url', (req, res) => {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  if (!clientId || !clientSecret) {
    res.status(503).json({
      error:
        'Autenticação Google requer GOOGLE_CLIENT_ID e GOOGLE_CLIENT_SECRET configurados em Settings > Secrets.',
      callbackUrl: `${getAppBaseUrl(req)}/api/auth/oauth/google/callback`,
    });
    return;
  }
  const redirectUri = `${getAppBaseUrl(req)}/api/auth/oauth/google/callback`;
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: 'openid email profile',
    state: signOAuthState('google'),
    prompt: 'select_account',
  });
  res.json({ url: `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}` });
});

app.get(
  ['/api/auth/oauth/google/callback', '/api/auth/oauth/google/callback/'],
  async (req, res) => {
    const code = typeof req.query.code === 'string' ? req.query.code : '';
    const state = typeof req.query.state === 'string' ? req.query.state : '';
    if (!code || !verifyOAuthState(state, 'google')) {
      res
        .status(400)
        .send(
          renderOAuthPopupHtml(
            { type: 'ESTUDA_OAUTH_ERROR', error: 'Estado OAuth inválido.' },
            'Falha na validação da autenticação Google.'
          )
        );
      return;
    }

    try {
      const redirectUri = `${getAppBaseUrl(req)}/api/auth/oauth/google/callback`;
      const tokenResp = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          code,
          client_id: process.env.GOOGLE_CLIENT_ID || '',
          client_secret: process.env.GOOGLE_CLIENT_SECRET || '',
          redirect_uri: redirectUri,
          grant_type: 'authorization_code',
        }),
      });
      const tokenData = (await tokenResp.json()) as { access_token?: string };
      if (!tokenData.access_token) {
        throw new Error('Token Google não recebido.');
      }

      const profileResp = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
        headers: { Authorization: `Bearer ${tokenData.access_token}` },
      });
      const profile = (await profileResp.json()) as {
        id: string;
        email: string;
        name?: string;
        picture?: string;
      };

      const user = upsertOAuthUser({
        provider: 'google',
        providerId: profile.id,
        email: profile.email,
        fullName: profile.name || profile.email.split('@')[0],
        avatarUrl: profile.picture || '',
      });
      const sessionToken = signSessionToken(user.id);
      setSessionCookie(req, res, sessionToken);

      res.send(
        renderOAuthPopupHtml(
          { type: 'ESTUDA_OAUTH_SUCCESS', token: sessionToken, user: sanitizeUser(user) },
          'Sessão iniciada com Google! A voltar ao ESTUDA+...'
        )
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro no login Google.';
      res
        .status(500)
        .send(
          renderOAuthPopupHtml({ type: 'ESTUDA_OAUTH_ERROR', error: msg }, msg)
        );
    }
  }
);

app.get('/api/auth/oauth/facebook/url', (req, res) => {
  const appId = process.env.FACEBOOK_APP_ID;
  const appSecret = process.env.FACEBOOK_APP_SECRET;
  if (!appId || !appSecret) {
    res.status(503).json({
      error:
        'Autenticação Facebook requer FACEBOOK_APP_ID e FACEBOOK_APP_SECRET configurados em Settings > Secrets.',
      callbackUrl: `${getAppBaseUrl(req)}/api/auth/oauth/facebook/callback`,
    });
    return;
  }
  const redirectUri = `${getAppBaseUrl(req)}/api/auth/oauth/facebook/callback`;
  const params = new URLSearchParams({
    client_id: appId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: 'email,public_profile',
    state: signOAuthState('facebook'),
  });
  res.json({ url: `https://www.facebook.com/v19.0/dialog/oauth?${params.toString()}` });
});

app.get(
  ['/api/auth/oauth/facebook/callback', '/api/auth/oauth/facebook/callback/'],
  async (req, res) => {
    const code = typeof req.query.code === 'string' ? req.query.code : '';
    const state = typeof req.query.state === 'string' ? req.query.state : '';
    if (!code || !verifyOAuthState(state, 'facebook')) {
      res
        .status(400)
        .send(
          renderOAuthPopupHtml(
            { type: 'ESTUDA_OAUTH_ERROR', error: 'Estado OAuth inválido.' },
            'Falha na validação da autenticação Facebook.'
          )
        );
      return;
    }

    try {
      const redirectUri = `${getAppBaseUrl(req)}/api/auth/oauth/facebook/callback`;
      const tokenUrl = new URL('https://graph.facebook.com/v19.0/oauth/access_token');
      tokenUrl.searchParams.set('client_id', process.env.FACEBOOK_APP_ID || '');
      tokenUrl.searchParams.set('client_secret', process.env.FACEBOOK_APP_SECRET || '');
      tokenUrl.searchParams.set('redirect_uri', redirectUri);
      tokenUrl.searchParams.set('code', code);

      const tokenResp = await fetch(tokenUrl.toString());
      const tokenData = (await tokenResp.json()) as { access_token?: string };
      if (!tokenData.access_token) {
        throw new Error('Token Facebook não recebido.');
      }

      const profileUrl = new URL('https://graph.facebook.com/me');
      profileUrl.searchParams.set('fields', 'id,name,email,picture.type(large)');
      profileUrl.searchParams.set('access_token', tokenData.access_token);
      const profileResp = await fetch(profileUrl.toString());
      const profile = (await profileResp.json()) as {
        id: string;
        name?: string;
        email?: string;
        picture?: { data?: { url?: string } };
      };

      const email = profile.email || `fb_${profile.id}@estuda-oauth.local`;
      const user = upsertOAuthUser({
        provider: 'facebook',
        providerId: profile.id,
        email,
        fullName: profile.name || 'Estudante ESTUDA+',
        avatarUrl: profile.picture?.data?.url || '',
      });
      const sessionToken = signSessionToken(user.id);
      setSessionCookie(req, res, sessionToken);

      res.send(
        renderOAuthPopupHtml(
          { type: 'ESTUDA_OAUTH_SUCCESS', token: sessionToken, user: sanitizeUser(user) },
          'Sessão iniciada com Facebook! A voltar ao ESTUDA+...'
        )
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro no login Facebook.';
      res
        .status(500)
        .send(
          renderOAuthPopupHtml({ type: 'ESTUDA_OAUTH_ERROR', error: msg }, msg)
        );
    }
  }
);

function upsertOAuthUser(params: {
  provider: 'google' | 'facebook';
  providerId: string;
  email: string;
  fullName: string;
  avatarUrl: string;
}): UserRow {
  const cleanEmail = params.email.trim().toLowerCase();
  const existing = db
    .prepare('SELECT * FROM users WHERE email = ? OR (auth_provider = ? AND provider_id = ?)')
    .get(cleanEmail, params.provider, params.providerId) as UserRow | undefined;

  const now = nowIso();
  if (existing) {
    db.prepare(
      `UPDATE users SET avatar_url = COALESCE(NULLIF(avatar_url, ''), ?), email_verified = 1, updated_at = ? WHERE id = ?`
    ).run(params.avatarUrl, now, existing.id);
    return db.prepare('SELECT * FROM users WHERE id = ?').get(existing.id) as UserRow;
  }

  const userId = crypto.randomUUID();
  const baseUsername = cleanEmail
    .split('@')[0]
    .replace(/[^a-z0-9_]/g, '')
    .slice(0, 18) || 'estudante';
  const username = `${baseUsername}_${crypto.randomBytes(2).toString('hex')}`;

  db.prepare(
    `INSERT INTO users (
      id, full_name, username, email, password_hash, grade_level, school,
      avatar_url, auth_provider, provider_id, email_verified, accepted_terms_at,
      onboarding_completed, created_at, updated_at
    ) VALUES (?, ?, ?, ?, NULL, '10.ª Classe', '', ?, ?, ?, 1, ?, 0, ?, ?)`
  ).run(
    userId,
    params.fullName,
    username,
    cleanEmail,
    params.avatarUrl,
    params.provider,
    params.providerId,
    now,
    now,
    now
  );

  return db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as UserRow;
}

// ==================== SUBJECTS ROUTES ====================

app.get('/api/subjects', requireAuth, (req: AuthenticatedRequest, res) => {
  const userId = req.user!.id;
  const rows = db
    .prepare(
      `SELECT s.*,
        (SELECT COUNT(*) FROM matrices m WHERE m.subject_id = s.id AND m.user_id = s.user_id) AS matrices_count,
        (SELECT COUNT(*) FROM lessons l WHERE l.subject_id = s.id AND l.user_id = s.user_id) AS lessons_count,
        (SELECT COUNT(*) FROM lessons l WHERE l.subject_id = s.id AND l.user_id = s.user_id AND l.completed = 1) AS completed_lessons_count
       FROM subjects s
       WHERE s.user_id = ?
       ORDER BY s.created_at ASC`
    )
    .all(userId);
  res.json({ subjects: rows });
});

app.post('/api/subjects', requireAuth, (req: AuthenticatedRequest, res) => {
  const userId = req.user!.id;
  const { name, names, color, examDate } = req.body as {
    name?: string;
    names?: string[];
    color?: string;
    examDate?: string;
  };

  const toCreate = Array.isArray(names)
    ? names.map((n) => n.trim()).filter((n) => n.length >= 2 && n.length <= 60)
    : name && name.trim().length >= 2
      ? [name.trim().slice(0, 60)]
      : [];

  if (toCreate.length === 0) {
    res.status(400).json({ error: 'Indica o nome da disciplina (mínimo 2 caracteres).' });
    return;
  }

  const palette = ['#D4AF37', '#DC2626', '#EAB308', '#EF4444', '#F59E0B', '#B91C1C'];
  const created: unknown[] = [];
  const now = nowIso();

  for (let i = 0; i < toCreate.length; i++) {
    const subjName = toCreate[i];
    const exists = db
      .prepare('SELECT id FROM subjects WHERE user_id = ? AND LOWER(name) = LOWER(?)')
      .get(userId, subjName);
    if (exists) continue;

    const id = crypto.randomUUID();
    const chosenColor = color || palette[i % palette.length];
    db.prepare(
      `INSERT INTO subjects (id, user_id, name, color, exam_date, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    ).run(id, userId, subjName, chosenColor, examDate || null, now);
    created.push(db.prepare('SELECT * FROM subjects WHERE id = ?').get(id));
  }

  res.status(201).json({ created });
});

app.patch('/api/subjects/:id', requireAuth, (req: AuthenticatedRequest, res) => {
  const userId = req.user!.id;
  const { id } = req.params;
  const subject = db
    .prepare('SELECT * FROM subjects WHERE id = ? AND user_id = ?')
    .get(id, userId) as { id: string; name: string; exam_date: string | null } | undefined;

  if (!subject) {
    res.status(404).json({ error: 'Disciplina não encontrada.' });
    return;
  }

  const { name, examDate } = req.body as { name?: string; examDate?: string | null };
  const nextName = name && name.trim().length >= 2 ? name.trim().slice(0, 60) : subject.name;
  const nextDate = examDate !== undefined ? examDate : subject.exam_date;

  db.prepare('UPDATE subjects SET name = ?, exam_date = ? WHERE id = ? AND user_id = ?').run(
    nextName,
    nextDate,
    id,
    userId
  );

  res.json({ subject: db.prepare('SELECT * FROM subjects WHERE id = ?').get(id) });
});

app.delete('/api/subjects/:id', requireAuth, (req: AuthenticatedRequest, res) => {
  const userId = req.user!.id;
  const { id } = req.params;
  const info = db
    .prepare('DELETE FROM subjects WHERE id = ? AND user_id = ?')
    .run(id, userId);
  if (info.changes === 0) {
    res.status(404).json({ error: 'Disciplina não encontrada.' });
    return;
  }
  res.json({ ok: true });
});

// ==================== MATRICES ROUTES ====================

app.get('/api/matrices', requireAuth, (req: AuthenticatedRequest, res) => {
  const userId = req.user!.id;
  const subjectId = typeof req.query.subjectId === 'string' ? req.query.subjectId : null;

  const rows = subjectId
    ? db
        .prepare(
          `SELECT m.*, s.name AS subject_name
           FROM matrices m
           JOIN subjects s ON s.id = m.subject_id
           WHERE m.user_id = ? AND m.subject_id = ?
           ORDER BY m.created_at DESC`
        )
        .all(userId, subjectId)
    : db
        .prepare(
          `SELECT m.*, s.name AS subject_name
           FROM matrices m
           JOIN subjects s ON s.id = m.subject_id
           WHERE m.user_id = ?
           ORDER BY m.created_at DESC`
        )
        .all(userId);

  const formatted = (rows as Array<Record<string, unknown>>).map((r) => ({
    ...r,
    topics: JSON.parse((r.extracted_topics_json as string) || '[]'),
  }));
  res.json({ matrices: formatted });
});

app.post('/api/matrices/analyze', requireAuth, async (req: AuthenticatedRequest, res) => {
  const user = req.user!;
  const { subjectId, customTitle, rawText, attachments } = req.body as {
    subjectId?: string;
    customTitle?: string;
    rawText?: string;
    attachments?: Array<{ mimeType: string; data: string }>;
  };

  if (!subjectId) {
    res.status(400).json({ error: 'Seleciona primeiro uma disciplina.' });
    return;
  }

  const subject = db
    .prepare('SELECT * FROM subjects WHERE id = ? AND user_id = ?')
    .get(subjectId, user.id) as { id: string; name: string } | undefined;

  if (!subject) {
    res.status(404).json({ error: 'Disciplina não encontrada na tua conta.' });
    return;
  }

  const safeText = (rawText || '').trim().slice(0, 20000);
  const safeAttachments = Array.isArray(attachments)
    ? attachments
        .filter(
          (a) =>
            a &&
            ALLOWED_MIME_TYPES.has(a.mimeType) &&
            typeof a.data === 'string' &&
            a.data.length > 0 &&
            a.data.length < 14_000_000
        )
        .slice(0, 4)
    : [];

  if (!safeText && safeAttachments.length === 0) {
    res.status(400).json({
      error: 'Escreve os temas da matriz ou envia uma fotografia / PDF da matriz.',
    });
    return;
  }

  try {
    const analysis = await analyzeMatrixWithAI({
      subjectName: subject.name,
      gradeLevel: user.grade_level,
      rawText: safeText,
      attachments: safeAttachments,
    });

    if (!analysis.topics || analysis.topics.length === 0) {
      res.status(422).json({
        error:
          'Não foi possível identificar temas claros nessa matriz. Tenta adicionar mais detalhes em texto ou uma imagem mais nítida.',
      });
      return;
    }

    const matrixId = crypto.randomUUID();
    const sourceType =
      safeAttachments.length > 0 && safeText
        ? 'mixed'
        : safeAttachments.some((a) => a.mimeType === 'application/pdf')
          ? 'pdf'
          : safeAttachments.length > 0
            ? 'image'
            : 'text';

    const finalTitle = (customTitle || '').trim() || analysis.title;
    const createdAt = nowIso();

    db.prepare(
      `INSERT INTO matrices (id, user_id, subject_id, title, raw_text, source_type, extracted_topics_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      matrixId,
      user.id,
      subject.id,
      finalTitle,
      safeText || analysis.overview,
      sourceType,
      JSON.stringify(analysis.topics),
      createdAt
    );

    res.status(201).json({
      matrix: {
        id: matrixId,
        subject_id: subject.id,
        subject_name: subject.name,
        title: finalTitle,
        raw_text: safeText || analysis.overview,
        source_type: sourceType,
        topics: analysis.topics,
        created_at: createdAt,
      },
      overview: analysis.overview,
    });
  } catch (err) {
    console.error('Matrix analysis error:', err);
    sendGeminiError(res, err, 'Erro ao analisar a matriz com a IA.');
  }
});

app.delete('/api/matrices/:id', requireAuth, (req: AuthenticatedRequest, res) => {
  const info = db
    .prepare('DELETE FROM matrices WHERE id = ? AND user_id = ?')
    .run(req.params.id, req.user!.id);
  if (info.changes === 0) {
    res.status(404).json({ error: 'Matriz não encontrada.' });
    return;
  }
  res.json({ ok: true });
});

// ==================== LESSONS (MODO DE ESTUDO) ====================

app.get('/api/lessons', requireAuth, (req: AuthenticatedRequest, res) => {
  const userId = req.user!.id;
  const matrixId = typeof req.query.matrixId === 'string' ? req.query.matrixId : null;

  const rows = matrixId
    ? db
        .prepare(
          `SELECT l.*, s.name AS subject_name
           FROM lessons l
           JOIN subjects s ON s.id = l.subject_id
           WHERE l.user_id = ? AND l.matrix_id = ?
           ORDER BY l.order_index ASC, l.created_at ASC`
        )
        .all(userId, matrixId)
    : db
        .prepare(
          `SELECT l.*, s.name AS subject_name
           FROM lessons l
           JOIN subjects s ON s.id = l.subject_id
           WHERE l.user_id = ?
           ORDER BY l.last_studied_at DESC, l.created_at DESC`
        )
        .all(userId);

  const lessons = (rows as Array<Record<string, unknown>>).map((l) => ({
    ...l,
    completed: Boolean(l.completed),
    is_favorite: Boolean(l.is_favorite),
    needs_attention: Boolean(l.needs_attention),
    content: JSON.parse((l.content_json as string) || '{}'),
  }));

  res.json({ lessons });
});

app.post('/api/lessons/generate', requireAuth, async (req: AuthenticatedRequest, res) => {
  const user = req.user!;
  const { matrixId, topicId } = req.body as { matrixId?: string; topicId?: string };

  if (!matrixId || !topicId) {
    res.status(400).json({ error: 'Indica a matriz e o tema a estudar.' });
    return;
  }

  const matrix = db
    .prepare(
      `SELECT m.*, s.name AS subject_name
       FROM matrices m
       JOIN subjects s ON s.id = m.subject_id
       WHERE m.id = ? AND m.user_id = ?`
    )
    .get(matrixId, user.id) as
    | {
        id: string;
        subject_id: string;
        subject_name: string;
        title: string;
        extracted_topics_json: string;
      }
    | undefined;

  if (!matrix) {
    res.status(404).json({ error: 'Matriz não encontrada.' });
    return;
  }

  // Return cached lesson if already generated
  const existing = db
    .prepare('SELECT * FROM lessons WHERE user_id = ? AND matrix_id = ? AND topic_id = ?')
    .get(user.id, matrixId, topicId) as Record<string, unknown> | undefined;

  if (existing) {
    const now = nowIso();
    db.prepare('UPDATE lessons SET last_studied_at = ? WHERE id = ?').run(
      now,
      existing.id
    );
    res.json({
      lesson: {
        ...existing,
        completed: Boolean(existing.completed),
        is_favorite: Boolean(existing.is_favorite),
        needs_attention: Boolean(existing.needs_attention),
        content: JSON.parse(existing.content_json as string),
      },
    });
    return;
  }

  const topics = JSON.parse(matrix.extracted_topics_json) as MatrixTopic[];
  const topicIndex = topics.findIndex((t) => t.id === topicId);
  if (topicIndex === -1) {
    res.status(404).json({ error: 'Tema não pertence à matriz selecionada.' });
    return;
  }

  try {
    const content = await generateLessonWithAI({
      subjectName: matrix.subject_name,
      gradeLevel: user.grade_level,
      matrixTitle: matrix.title,
      topic: topics[topicIndex],
      allMatrixTopics: topics,
    });

    const lessonId = crypto.randomUUID();
    const now = nowIso();

    db.prepare(
      `INSERT INTO lessons (
        id, user_id, subject_id, matrix_id, topic_id, topic_title, order_index,
        content_json, completed, is_favorite, needs_attention, last_studied_at, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, 0, 0, ?, ?)`
    ).run(
      lessonId,
      user.id,
      matrix.subject_id,
      matrix.id,
      topics[topicIndex].id,
      topics[topicIndex].title,
      topicIndex,
      JSON.stringify(content),
      now,
      now
    );

    const saved = db.prepare('SELECT * FROM lessons WHERE id = ?').get(lessonId) as Record<
      string,
      unknown
    >;

    res.status(201).json({
      lesson: {
        ...saved,
        completed: false,
        is_favorite: false,
        needs_attention: false,
        content,
      },
    });
  } catch (err) {
    console.error('Lesson generation error:', err);
    sendGeminiError(res, err, 'Erro ao gerar a aula.');
  }
});

app.patch('/api/lessons/:id', requireAuth, (req: AuthenticatedRequest, res) => {
  const userId = req.user!.id;
  const lesson = db
    .prepare('SELECT * FROM lessons WHERE id = ? AND user_id = ?')
    .get(req.params.id, userId) as
    | { id: string; completed: number; is_favorite: number; needs_attention: number }
    | undefined;

  if (!lesson) {
    res.status(404).json({ error: 'Aula não encontrada.' });
    return;
  }

  const { completed, isFavorite, needsAttention } = req.body as {
    completed?: boolean;
    isFavorite?: boolean;
    needsAttention?: boolean;
  };

  const nextCompleted =
    typeof completed === 'boolean' ? (completed ? 1 : 0) : lesson.completed;
  const nextFav =
    typeof isFavorite === 'boolean' ? (isFavorite ? 1 : 0) : lesson.is_favorite;
  const nextAttention =
    typeof needsAttention === 'boolean'
      ? needsAttention
        ? 1
        : 0
      : lesson.needs_attention;

  db.prepare(
    `UPDATE lessons SET completed = ?, is_favorite = ?, needs_attention = ?, last_studied_at = ?
     WHERE id = ? AND user_id = ?`
  ).run(nextCompleted, nextFav, nextAttention, nowIso(), lesson.id, userId);

  const updated = db.prepare('SELECT * FROM lessons WHERE id = ?').get(lesson.id) as Record<
    string,
    unknown
  >;
  res.json({
    lesson: {
      ...updated,
      completed: Boolean(updated.completed),
      is_favorite: Boolean(updated.is_favorite),
      needs_attention: Boolean(updated.needs_attention),
      content: JSON.parse(updated.content_json as string),
    },
  });
});

// ==================== EXAM SIMULATOR ROUTES ====================

app.get('/api/exams', requireAuth, (req: AuthenticatedRequest, res) => {
  const rows = db
    .prepare(
      `SELECT e.*, s.name AS subject_name, m.title AS matrix_title
       FROM exams e
       JOIN subjects s ON s.id = e.subject_id
       JOIN matrices m ON m.id = e.matrix_id
       WHERE e.user_id = ?
       ORDER BY e.started_at DESC
       LIMIT 30`
    )
    .all(req.user!.id) as Array<Record<string, unknown>>;

  const exams = rows.map((e) => ({
    ...e,
    questions: JSON.parse((e.questions_json as string) || '[]'),
    answers: e.answers_json ? JSON.parse(e.answers_json as string) : null,
    grading: e.grading_json ? JSON.parse(e.grading_json as string) : null,
  }));

  res.json({ exams });
});

app.post('/api/exams/generate', requireAuth, async (req: AuthenticatedRequest, res) => {
  const user = req.user!;
  const { matrixId, questionCount } = req.body as {
    matrixId?: string;
    questionCount?: number;
  };

  if (!matrixId) {
    res.status(400).json({ error: 'Seleciona uma matriz para gerar o simulado.' });
    return;
  }

  const matrix = db
    .prepare(
      `SELECT m.*, s.name AS subject_name
       FROM matrices m
       JOIN subjects s ON s.id = m.subject_id
       WHERE m.id = ? AND m.user_id = ?`
    )
    .get(matrixId, user.id) as
    | {
        id: string;
        subject_id: string;
        subject_name: string;
        title: string;
        extracted_topics_json: string;
      }
    | undefined;

  if (!matrix) {
    res.status(404).json({ error: 'Matriz não encontrada.' });
    return;
  }

  const topics = JSON.parse(matrix.extracted_topics_json) as MatrixTopic[];
  try {
    const generated = await generateExamWithAI({
      subjectName: matrix.subject_name,
      gradeLevel: user.grade_level,
      matrixTitle: matrix.title,
      topics,
      questionCount: questionCount || 8,
    });

    const examId = crypto.randomUUID();
    const startedAt = nowIso();

    db.prepare(
      `INSERT INTO exams (id, user_id, subject_id, matrix_id, title, duration_minutes, questions_json, status, started_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'in_progress', ?)`
    ).run(
      examId,
      user.id,
      matrix.subject_id,
      matrix.id,
      generated.title,
      generated.durationMinutes,
      JSON.stringify(generated.questions),
      startedAt
    );

    res.status(201).json({
      exam: {
        id: examId,
        subject_id: matrix.subject_id,
        subject_name: matrix.subject_name,
        matrix_id: matrix.id,
        matrix_title: matrix.title,
        title: generated.title,
        duration_minutes: generated.durationMinutes,
        questions: generated.questions,
        status: 'in_progress',
        started_at: startedAt,
      },
    });
  } catch (err) {
    console.error('Exam generation error:', err);
    sendGeminiError(res, err, 'Erro ao gerar o simulado.');
  }
});

app.post('/api/exams/:id/submit', requireAuth, async (req: AuthenticatedRequest, res) => {
  const user = req.user!;
  const { answers } = req.body as {
    answers?: Record<string, string | number | null>;
  };

  const exam = db
    .prepare(
      `SELECT e.*, s.name AS subject_name
       FROM exams e
       JOIN subjects s ON s.id = e.subject_id
       WHERE e.id = ? AND e.user_id = ?`
    )
    .get(req.params.id, user.id) as
    | {
        id: string;
        matrix_id: string;
        subject_name: string;
        questions_json: string;
        status: string;
      }
    | undefined;

  if (!exam) {
    res.status(404).json({ error: 'Simulado não encontrado.' });
    return;
  }

  if (exam.status === 'completed') {
    const existingRow = db
      .prepare('SELECT grading_json, completed_at FROM exams WHERE id = ? AND user_id = ?')
      .get(exam.id, user.id) as { grading_json: string | null; completed_at: string | null };
    res.json({
      examId: exam.id,
      grading: existingRow.grading_json ? JSON.parse(existingRow.grading_json) : null,
      completedAt: existingRow.completed_at,
    });
    return;
  }

  const questions = JSON.parse(exam.questions_json) as ExamQuestion[];

  try {
    const grading = await gradeExamWithAI({
      subjectName: exam.subject_name,
      gradeLevel: user.grade_level,
      questions,
      answers: answers || {},
    });

    const completedAt = nowIso();
    db.prepare(
      `UPDATE exams
       SET answers_json = ?, grading_json = ?, score_percent = ?, score_20 = ?, status = 'completed', completed_at = ?
       WHERE id = ? AND user_id = ?`
    ).run(
      JSON.stringify(answers || {}),
      JSON.stringify(grading),
      grading.scorePercent,
      grading.score20,
      completedAt,
      exam.id,
      user.id
    );

    // Flag matching lessons with weak topics as needs_attention = 1
    if (grading.weakTopics.length > 0) {
      const lessons = db
        .prepare('SELECT id, topic_title FROM lessons WHERE matrix_id = ? AND user_id = ?')
        .all(exam.matrix_id, user.id) as Array<{ id: string; topic_title: string }>;

      for (const lesson of lessons) {
        const isWeak = grading.weakTopics.some(
          (wt) =>
            wt.toLowerCase().includes(lesson.topic_title.toLowerCase()) ||
            lesson.topic_title.toLowerCase().includes(wt.toLowerCase())
        );
        if (isWeak) {
          db.prepare('UPDATE lessons SET needs_attention = 1 WHERE id = ?').run(lesson.id);
        }
      }
    }

    res.json({
      examId: exam.id,
      grading,
      completedAt,
    });
  } catch (err) {
    console.error('Exam grading error:', err);
    sendGeminiError(res, err, 'Erro ao corrigir o simulado.');
  }
});

app.delete('/api/exams/:id', requireAuth, (req: AuthenticatedRequest, res) => {
  const info = db
    .prepare('DELETE FROM exams WHERE id = ? AND user_id = ?')
    .run(req.params.id, req.user!.id);
  if (info.changes === 0) {
    res.status(404).json({ error: 'Simulado não encontrado.' });
    return;
  }
  res.json({ ok: true });
});

// ==================== STUDY PLANS ROUTES ====================

app.get('/api/study-plans', requireAuth, (req: AuthenticatedRequest, res) => {
  const rows = db
    .prepare(
      `SELECT p.*, s.name AS subject_name, m.title AS matrix_title
       FROM study_plans p
       JOIN subjects s ON s.id = p.subject_id
       JOIN matrices m ON m.id = p.matrix_id
       WHERE p.user_id = ?
       ORDER BY p.created_at DESC`
    )
    .all(req.user!.id) as Array<Record<string, unknown>>;

  const plans = rows.map((p) => ({
    ...p,
    schedule: JSON.parse((p.schedule_json as string) || '[]'),
  }));
  res.json({ plans });
});

app.post('/api/study-plans/generate', requireAuth, async (req: AuthenticatedRequest, res) => {
  const user = req.user!;
  const { matrixId, examDate, dailyMinutes } = req.body as {
    matrixId?: string;
    examDate?: string;
    dailyMinutes?: number;
  };

  if (!matrixId || !examDate) {
    res.status(400).json({ error: 'Seleciona a matriz e a data da prova.' });
    return;
  }

  const matrix = db
    .prepare(
      `SELECT m.*, s.name AS subject_name
       FROM matrices m
       JOIN subjects s ON s.id = m.subject_id
       WHERE m.id = ? AND m.user_id = ?`
    )
    .get(matrixId, user.id) as
    | {
        id: string;
        subject_id: string;
        subject_name: string;
        extracted_topics_json: string;
      }
    | undefined;

  if (!matrix) {
    res.status(404).json({ error: 'Matriz não encontrada.' });
    return;
  }

  const topics = JSON.parse(matrix.extracted_topics_json) as MatrixTopic[];
  const lessonStates = db
    .prepare('SELECT topic_id, completed, needs_attention FROM lessons WHERE matrix_id = ? AND user_id = ?')
    .all(matrix.id, user.id) as Array<{
    topic_id: string;
    completed: number;
    needs_attention: number;
  }>;

  const enrichedTopics = topics.map((t) => {
    const state = lessonStates.find((l) => l.topic_id === t.id);
    return {
      ...t,
      completed: Boolean(state?.completed),
      needsAttention: Boolean(state?.needs_attention),
    };
  });

  try {
    const todayDate = new Date().toISOString().slice(0, 10);
    const mins = Math.min(Math.max(Number(dailyMinutes) || 60, 15), 360);

    const schedule = await generateStudyPlanWithAI({
      subjectName: matrix.subject_name,
      gradeLevel: user.grade_level,
      examDate,
      todayDate,
      dailyMinutes: mins,
      topics: enrichedTopics,
    });

    const planId = crypto.randomUUID();
    const createdAt = nowIso();

    db.prepare(
      `INSERT INTO study_plans (id, user_id, subject_id, matrix_id, exam_date, daily_minutes, schedule_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      planId,
      user.id,
      matrix.subject_id,
      matrix.id,
      examDate,
      mins,
      JSON.stringify(schedule),
      createdAt
    );

    db.prepare('UPDATE subjects SET exam_date = ? WHERE id = ? AND user_id = ?').run(
      examDate,
      matrix.subject_id,
      user.id
    );

    res.status(201).json({
      plan: {
        id: planId,
        subject_id: matrix.subject_id,
        subject_name: matrix.subject_name,
        matrix_id: matrix.id,
        exam_date: examDate,
        daily_minutes: mins,
        schedule,
        created_at: createdAt,
      },
    });
  } catch (err) {
    console.error('Study plan error:', err);
    sendGeminiError(res, err, 'Erro ao criar o plano de preparação.');
  }
});

app.patch('/api/study-plans/:id/toggle-day', requireAuth, (req: AuthenticatedRequest, res) => {
  const { dayIndex } = req.body as { dayIndex?: number };
  const plan = db
    .prepare('SELECT * FROM study_plans WHERE id = ? AND user_id = ?')
    .get(req.params.id, req.user!.id) as { id: string; schedule_json: string } | undefined;

  if (!plan || typeof dayIndex !== 'number') {
    res.status(404).json({ error: 'Plano não encontrado.' });
    return;
  }

  const schedule = JSON.parse(plan.schedule_json) as StudyPlanDay[];
  if (dayIndex < 0 || dayIndex >= schedule.length) {
    res.status(400).json({ error: 'Dia inválido.' });
    return;
  }

  schedule[dayIndex].completed = !schedule[dayIndex].completed;
  db.prepare('UPDATE study_plans SET schedule_json = ? WHERE id = ?').run(
    JSON.stringify(schedule),
    plan.id
  );
  res.json({ schedule });
});

// ==================== DASHBOARD PROGRESS ROUTE ====================

app.get('/api/dashboard', requireAuth, (req: AuthenticatedRequest, res) => {
  const userId = req.user!.id;

  const subjects = db
    .prepare('SELECT * FROM subjects WHERE user_id = ? ORDER BY created_at ASC')
    .all(userId) as Array<{ id: string; name: string; color: string; exam_date: string | null }>;

  const matrices = db
    .prepare('SELECT id, subject_id, title, extracted_topics_json, created_at FROM matrices WHERE user_id = ?')
    .all(userId) as Array<{
    id: string;
    subject_id: string;
    title: string;
    extracted_topics_json: string;
    created_at: string;
  }>;

  const lessons = db
    .prepare(
      `SELECT l.id, l.subject_id, l.matrix_id, l.topic_id, l.topic_title, l.completed, l.is_favorite, l.needs_attention, s.name AS subject_name
       FROM lessons l
       JOIN subjects s ON s.id = l.subject_id
       WHERE l.user_id = ?`
    )
    .all(userId) as Array<{
    id: string;
    subject_id: string;
    matrix_id: string;
    topic_id: string;
    topic_title: string;
    completed: number;
    is_favorite: number;
    needs_attention: number;
    subject_name: string;
  }>;

  const completedExams = db
    .prepare(
      `SELECT e.id, e.title, e.score_20, e.score_percent, e.completed_at, s.name AS subject_name, e.grading_json
       FROM exams e
       JOIN subjects s ON s.id = e.subject_id
       WHERE e.user_id = ? AND e.status = 'completed'
       ORDER BY e.completed_at DESC
       LIMIT 10`
    )
    .all(userId) as Array<{
    id: string;
    title: string;
    score_20: number;
    score_percent: number;
    completed_at: string;
    subject_name: string;
    grading_json: string | null;
  }>;

  let totalTopicsInMatrices = 0;
  for (const m of matrices) {
    try {
      const parsed = JSON.parse(m.extracted_topics_json) as MatrixTopic[];
      totalTopicsInMatrices += parsed.length;
    } catch {
      // skip invalid json
    }
  }

  const completedLessonsCount = lessons.filter((l) => l.completed === 1).length;
  const denominator = Math.max(totalTopicsInMatrices, lessons.length, 1);
  const progressPercent =
    totalTopicsInMatrices === 0 && lessons.length === 0
      ? 0
      : Math.min(100, Math.round((completedLessonsCount / denominator) * 100));

  const averageScore20 =
    completedExams.length > 0
      ? Number(
          (
            completedExams.reduce((acc, e) => acc + (e.score_20 || 0), 0) /
            completedExams.length
          ).toFixed(1)
        )
      : null;

  const attentionTopics = lessons
    .filter((l) => l.needs_attention === 1)
    .map((l) => ({
      lessonId: l.id,
      matrixId: l.matrix_id,
      topicId: l.topic_id,
      topicTitle: l.topic_title,
      subjectName: l.subject_name,
    }));

  // Also collect recent weak topics from completed exams if not yet in lessons
  for (const ex of completedExams.slice(0, 3)) {
    if (!ex.grading_json) continue;
    try {
      const g = JSON.parse(ex.grading_json) as { weakTopics?: string[] };
      for (const wt of g.weakTopics || []) {
        if (!attentionTopics.some((a) => a.topicTitle.toLowerCase() === wt.toLowerCase())) {
          attentionTopics.push({
            lessonId: '',
            matrixId: '',
            topicId: '',
            topicTitle: wt,
            subjectName: ex.subject_name,
          });
        }
      }
    } catch {
      // ignore
    }
  }

  res.json({
    summary: {
      subjectsCount: subjects.length,
      matricesCount: matrices.length,
      totalTopicsCount: totalTopicsInMatrices,
      completedLessonsCount,
      favoritesCount: lessons.filter((l) => l.is_favorite === 1).length,
      progressPercent,
      averageScore20,
      examsCompletedCount: completedExams.length,
    },
    subjects,
    recentExams: completedExams.map((e) => ({
      id: e.id,
      title: e.title,
      score20: e.score_20,
      scorePercent: e.score_percent,
      completedAt: e.completed_at,
      subjectName: e.subject_name,
    })),
    attentionTopics: attentionTopics.slice(0, 8),
  });
});

// ==================== AI TUTOR CHAT ROUTES ====================

app.get('/api/tutor/messages', requireAuth, (req: AuthenticatedRequest, res) => {
  const userId = req.user!.id;
  const subjectId = typeof req.query.subjectId === 'string' ? req.query.subjectId : null;

  const messages = subjectId
    ? db
        .prepare(
          'SELECT * FROM tutor_messages WHERE user_id = ? AND subject_id = ? ORDER BY created_at ASC LIMIT 60'
        )
        .all(userId, subjectId)
    : db
        .prepare('SELECT * FROM tutor_messages WHERE user_id = ? ORDER BY created_at ASC LIMIT 60')
        .all(userId);

  res.json({ messages });
});

app.post('/api/tutor/chat', requireAuth, async (req: AuthenticatedRequest, res) => {
  const user = req.user!;
  const { subjectId, matrixId, message } = req.body as {
    subjectId?: string;
    matrixId?: string;
    message?: string;
  };

  const cleanMsg = (message || '').trim().slice(0, 4000);
  if (!cleanMsg) {
    res.status(400).json({ error: 'Escreve uma pergunta para o teu professor particular IA.' });
    return;
  }

  let subjectName = 'Estudo Geral';
  if (subjectId) {
    const subj = db
      .prepare('SELECT name FROM subjects WHERE id = ? AND user_id = ?')
      .get(subjectId, user.id) as { name: string } | undefined;
    if (subj) subjectName = subj.name;
  }

  let matrixTitle = 'Sem matriz selecionada';
  let topics: MatrixTopic[] = [];

  if (matrixId) {
    const mat = db
      .prepare('SELECT title, extracted_topics_json FROM matrices WHERE id = ? AND user_id = ?')
      .get(matrixId, user.id) as { title: string; extracted_topics_json: string } | undefined;
    if (mat) {
      matrixTitle = mat.title;
      topics = JSON.parse(mat.extracted_topics_json) as MatrixTopic[];
    }
  } else if (subjectId) {
    const latestMat = db
      .prepare(
        'SELECT title, extracted_topics_json FROM matrices WHERE subject_id = ? AND user_id = ? ORDER BY created_at DESC LIMIT 1'
      )
      .get(subjectId, user.id) as { title: string; extracted_topics_json: string } | undefined;
    if (latestMat) {
      matrixTitle = latestMat.title;
      topics = JSON.parse(latestMat.extracted_topics_json) as MatrixTopic[];
    }
  }

  const history = (
    subjectId
      ? db
          .prepare(
            'SELECT role, content FROM tutor_messages WHERE user_id = ? AND subject_id = ? ORDER BY created_at DESC LIMIT 10'
          )
          .all(user.id, subjectId)
      : db
          .prepare(
            'SELECT role, content FROM tutor_messages WHERE user_id = ? AND subject_id IS NULL ORDER BY created_at DESC LIMIT 10'
          )
          .all(user.id)
  ) as Array<{ role: 'user' | 'assistant'; content: string }>;

  history.reverse();

  try {
    const reply = await tutorChatWithAI({
      studentName: user.full_name,
      gradeLevel: user.grade_level,
      subjectName,
      matrixTitle,
      topics,
      history,
      userMessage: cleanMsg,
    });

    const userMsgId = crypto.randomUUID();
    const assistantMsgId = crypto.randomUUID();
    const t1 = nowIso();
    const t2 = new Date(Date.now() + 10).toISOString();

    db.prepare(
      `INSERT INTO tutor_messages (id, user_id, subject_id, matrix_id, role, content, created_at)
       VALUES (?, ?, ?, ?, 'user', ?, ?)`
    ).run(userMsgId, user.id, subjectId || null, matrixId || null, cleanMsg, t1);

    db.prepare(
      `INSERT INTO tutor_messages (id, user_id, subject_id, matrix_id, role, content, created_at)
       VALUES (?, ?, ?, ?, 'assistant', ?, ?)`
    ).run(assistantMsgId, user.id, subjectId || null, matrixId || null, reply, t2);

    res.json({
      userMessage: { id: userMsgId, role: 'user', content: cleanMsg, created_at: t1 },
      assistantMessage: {
        id: assistantMsgId,
        role: 'assistant',
        content: reply,
        created_at: t2,
      },
    });
  } catch (err) {
    console.error('Tutor chat error:', err);
    sendGeminiError(res, err, 'Erro no assistente IA.');
  }
});

app.delete('/api/tutor/messages', requireAuth, (req: AuthenticatedRequest, res) => {
  const userId = req.user!.id;
  const subjectId = typeof req.query.subjectId === 'string' ? req.query.subjectId : null;
  if (subjectId) {
    db.prepare('DELETE FROM tutor_messages WHERE user_id = ? AND subject_id = ?').run(
      userId,
      subjectId
    );
  } else {
    db.prepare('DELETE FROM tutor_messages WHERE user_id = ?').run(userId);
  }
  res.json({ ok: true });
});

// ==================== PUBLIC COMMUNITY CHAT ROUTES ====================
registerPublicChatRoutes(app);

// ==================== SERVER STARTUP (VITE / STATIC + WEBSOCKETS) ====================

async function startServer() {
  const PORT = Number(process.env.PORT) || 3000;
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const httpServer = http.createServer(app);
  attachPublicChatWebSocket(httpServer);

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`ESTUDA+ server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
