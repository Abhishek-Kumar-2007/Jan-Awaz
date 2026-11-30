const fs = require('fs');
const path = require('path');
const { DatabaseSync } = require('node:sqlite');
const config = require('../config');
const { hashPassword } = require('../utils/security');

function initSchema(db) {
  db.exec(`
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      phone TEXT,
      password_hash TEXT NOT NULL,
      language TEXT NOT NULL DEFAULT 'en',
      auth_provider TEXT NOT NULL DEFAULT 'local',
      google_email_verified INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS departments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      handled_categories TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS admins (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      unique_email TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      department_id INTEGER REFERENCES departments(id),
      auth_provider TEXT NOT NULL DEFAULT 'local',
      google_email_verified INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS areas (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      boundary TEXT NOT NULL,
      city TEXT NOT NULL,
      center_lat REAL NOT NULL,
      center_lng REAL NOT NULL
    );

    CREATE TABLE IF NOT EXISTS complaints (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id),
      area_id INTEGER REFERENCES areas(id),
      category TEXT NOT NULL,
      severity TEXT NOT NULL DEFAULT 'medium',
      description TEXT NOT NULL,
      original_language TEXT NOT NULL DEFAULT 'en',
      translated_text TEXT NOT NULL,
      photo_url TEXT,
      photo_hash TEXT,
      photo_sha256 TEXT,
      photo_meta TEXT,
      latitude REAL NOT NULL,
      longitude REAL NOT NULL,
      status TEXT NOT NULL DEFAULT 'submitted',
      progress_percent INTEGER NOT NULL DEFAULT 0,
      spam_score REAL NOT NULL DEFAULT 0,
      spam_reasons TEXT NOT NULL DEFAULT '[]',
      duplicate_of INTEGER REFERENCES complaints(id),
      reported_by_count INTEGER NOT NULL DEFAULT 1,
      department_id INTEGER REFERENCES departments(id),
      ai_confidence REAL NOT NULL DEFAULT 0.85,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      resolved_at TEXT
    );

    CREATE TABLE IF NOT EXISTS complaint_updates (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      complaint_id INTEGER NOT NULL REFERENCES complaints(id) ON DELETE CASCADE,
      admin_id INTEGER REFERENCES admins(id),
      status TEXT NOT NULL,
      progress_percent INTEGER,
      note TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS predictions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      area_id INTEGER NOT NULL REFERENCES areas(id),
      category TEXT NOT NULL,
      predicted_level TEXT NOT NULL,
      period TEXT NOT NULL,
      reason TEXT NOT NULL,
      confidence REAL NOT NULL DEFAULT 0.78,
      generated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      complaint_id INTEGER REFERENCES complaints(id) ON DELETE CASCADE,
      message TEXT NOT NULL,
      channel TEXT NOT NULL DEFAULT 'in_app',
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS admin_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      admin_id INTEGER NOT NULL REFERENCES admins(id),
      action TEXT NOT NULL,
      target_type TEXT NOT NULL,
      target_id INTEGER,
      details TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS email_verifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT NOT NULL,
      portal TEXT NOT NULL DEFAULT 'user',
      code_hash TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      used INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS email_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      to_email TEXT NOT NULL,
      subject TEXT NOT NULL,
      body_text TEXT NOT NULL,
      delivery_mode TEXT NOT NULL DEFAULT 'local_outbox',
      status TEXT NOT NULL DEFAULT 'logged',
      error_message TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  // Safe migrations for existing SQLite files
  const safeAddColumn = (table, colDef) => {
    try {
      db.exec(`ALTER TABLE ${table} ADD COLUMN ${colDef}`);
    } catch {
      // Column already exists
    }
  };
  safeAddColumn('users', "auth_provider TEXT NOT NULL DEFAULT 'local'");
  safeAddColumn('users', 'google_email_verified INTEGER NOT NULL DEFAULT 0');
  safeAddColumn('admins', "auth_provider TEXT NOT NULL DEFAULT 'local'");
  safeAddColumn('admins', 'google_email_verified INTEGER NOT NULL DEFAULT 0');
  safeAddColumn('complaints', 'progress_percent INTEGER NOT NULL DEFAULT 0');
  safeAddColumn('complaint_updates', 'progress_percent INTEGER');
}

function daysAgoIso(days, hoursOffset = 0) {
  const ms = Date.now() - days * 86400000 - hoursOffset * 3600000;
  return new Date(ms).toISOString();
}

function seedDatabase(db) {
  const existingDepts = db.prepare('SELECT COUNT(*) AS count FROM departments').get();
  if (existingDepts.count > 0) return;

  const insertDept = db.prepare('INSERT INTO departments (name, handled_categories) VALUES (?, ?)');
  const depts = [
    ['Roads & Public Works', JSON.stringify(['road'])],
    ['Solid Waste Management', JSON.stringify(['garbage'])],
    ['Water Supply & Sewerage', JSON.stringify(['water'])],
    ['Streetlights & Electrical', JSON.stringify(['electricity'])],
    ['Sanitation & Public Health', JSON.stringify(['sanitation'])],
    ['General Civic Grievances', JSON.stringify(['other'])],
  ];
  for (const [name, cats] of depts) {
    insertDept.run(name, cats);
  }

  const insertArea = db.prepare(
    'INSERT INTO areas (name, boundary, city, center_lat, center_lng) VALUES (?, ?, ?, ?, ?)'
  );
  const areas = [
    [
      'Indiranagar',
      JSON.stringify({
        type: 'Polygon',
        coordinates: [
          [
            [12.965, 77.625],
            [12.990, 77.625],
            [12.990, 77.655],
            [12.965, 77.655],
          ],
        ],
      }),
      'Bengaluru',
      12.9784,
      77.6408,
    ],
    [
      'Koramangala',
      JSON.stringify({
        type: 'Polygon',
        coordinates: [
          [
            [12.920, 77.610],
            [12.950, 77.610],
            [12.950, 77.645],
            [12.920, 77.645],
          ],
        ],
      }),
      'Bengaluru',
      12.9352,
      77.6245,
    ],
    [
      'Jayanagar',
      JSON.stringify({
        type: 'Polygon',
        coordinates: [
          [
            [12.915, 77.570],
            [12.945, 77.570],
            [12.945, 77.600],
            [12.915, 77.600],
          ],
        ],
      }),
      'Bengaluru',
      12.9308,
      77.5838,
    ],
    [
      'Whitefield',
      JSON.stringify({
        type: 'Polygon',
        coordinates: [
          [
            [12.955, 77.720],
            [12.990, 77.720],
            [12.990, 77.765],
            [12.955, 77.765],
          ],
        ],
      }),
      'Bengaluru',
      12.9698,
      77.7499,
    ],
    [
      'Malleswaram',
      JSON.stringify({
        type: 'Polygon',
        coordinates: [
          [
            [12.990, 77.555],
            [13.020, 77.555],
            [13.020, 77.585],
            [12.990, 77.585],
          ],
        ],
      }),
      'Bengaluru',
      13.0055,
      77.5692,
    ],
  ];
  for (const area of areas) {
    insertArea.run(...area);
  }

  const adminPass = hashPassword('admin123');

  const insertAdmin = db.prepare(
    'INSERT INTO admins (unique_email, name, password_hash, department_id, auth_provider, google_email_verified, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
  );
  insertAdmin.run('admin@janawaz.gov', 'System Admin', adminPass, 1, 'local', 0, daysAgoIso(40));
  insertAdmin.run(
    'rahulkr191975@gmail.com',
    'Rahul Kumar (Admin)',
    hashPassword('rahul1232@'),
    1,
    'google',
    1,
    new Date().toISOString()
  );
}

function createDatabase(dbPath = config.DB_PATH) {
  if (dbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }
  const db = new DatabaseSync(dbPath);
  initSchema(db);
  seedDatabase(db);
  return db;
}

module.exports = {
  createDatabase,
  initSchema,
  seedDatabase,
};
