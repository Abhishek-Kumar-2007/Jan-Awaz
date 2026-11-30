const fs = require('fs');
const path = require('path');

const ROOT_DIR = path.resolve(__dirname, '../..');
const ENV_PATH = path.join(ROOT_DIR, '.env');

if (fs.existsSync(ENV_PATH) && typeof process.loadEnvFile === 'function') {
  try {
    process.loadEnvFile(ENV_PATH);
  } catch {
    // ignore malformed .env
  }
}

const DATA_DIR = path.join(ROOT_DIR, 'data');
const UPLOAD_DIR = path.join(ROOT_DIR, 'uploads');

module.exports = {
  PORT: Number(process.env.PORT || 4000),
  APP_BASE_URL: process.env.APP_BASE_URL || `http://localhost:${Number(process.env.PORT || 4000)}`,
  JWT_SECRET: process.env.JWT_SECRET || 'janawaz-dev-secret-change-in-production-2026',
  JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN || '7d',
  DB_PATH: process.env.DB_PATH || path.join(DATA_DIR, 'janawaz.db'),
  DATA_DIR,
  UPLOAD_DIR,
  CLIENT_DIST_DIR: path.join(ROOT_DIR, 'client', 'dist'),
  CATEGORIES: ['road', 'garbage', 'water', 'electricity', 'sanitation', 'other'],
  SEVERITIES: ['low', 'medium', 'high', 'critical'],
  STATUSES: ['submitted', 'flagged_review', 'in_progress', 'resolved', 'rejected'],
  SUPPORTED_LANGUAGES: ['en', 'hi', 'mr', 'ta', 'bn'],
  DUPLICATE_DISTANCE_METERS: 200,
  SPAM_FLAG_THRESHOLD: 0.5,
  LLM_API_KEY: process.env.ANTHROPIC_API_KEY || process.env.GEMINI_API_KEY || '',
  GMAIL_USER: process.env.GMAIL_USER || '',
  GMAIL_APP_PASSWORD: process.env.GMAIL_APP_PASSWORD || '',
  SMTP_HOST: process.env.SMTP_HOST || '',
  SMTP_PORT: Number(process.env.SMTP_PORT || 587),
  SMTP_SECURE: process.env.SMTP_SECURE === 'true',
  SMTP_USER: process.env.SMTP_USER || '',
  SMTP_PASS: process.env.SMTP_PASS || '',
  EMAIL_FROM: process.env.EMAIL_FROM || process.env.GMAIL_USER || 'JanAwaz Civic Platform <noreply@janawaz.local>',
  GOOGLE_CLIENT_ID: process.env.GOOGLE_CLIENT_ID || '',
  GOOGLE_CLIENT_SECRET: process.env.GOOGLE_CLIENT_SECRET || '',
};
