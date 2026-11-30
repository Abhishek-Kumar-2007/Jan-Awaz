const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const fs = require('fs');
const path = require('path');
const config = require('./config');
const { createDatabase } = require('./db/database');
const createAuthRouter = require('./routes/auth');
const createPublicRouter = require('./routes/public');
const createComplaintsRouter = require('./routes/complaints');
const createAdminRouter = require('./routes/admin');
const createAiRouter = require('./routes/ai');

function createApp(options = {}) {
  const db = options.db || createDatabase(options.dbPath || config.DB_PATH);
  const uploadDir = options.uploadDir || config.UPLOAD_DIR;
  const clientDistDir = options.clientDistDir || config.CLIENT_DIST_DIR;

  fs.mkdirSync(uploadDir, { recursive: true });

  const app = express();
  app.use(
    helmet({
      contentSecurityPolicy: false,
      crossOriginEmbedderPolicy: false,
    })
  );
  app.use(cors());
  app.use(express.json({ limit: '4mb' }));
  app.use(express.urlencoded({ extended: true }));

  app.use('/uploads', express.static(uploadDir));

  app.use('/api/auth', createAuthRouter(db));
  app.use('/api', createPublicRouter(db));
  app.use('/api/complaints', createComplaintsRouter(db, uploadDir));
  app.use('/api/admin', createAdminRouter(db));
  app.use('/api/ai', createAiRouter(db));

  if (fs.existsSync(clientDistDir)) {
    app.use(express.static(clientDistDir));
    app.get(/^(?!\/api|\/uploads).*/, (_req, res) => {
      res.sendFile(path.join(clientDistDir, 'index.html'));
    });
  }

  return { app, db };
}

module.exports = { createApp };
