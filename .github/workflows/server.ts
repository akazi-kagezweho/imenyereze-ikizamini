import express from "express";
import { createServer as createViteServer } from "vite";
import Database from "better-sqlite3";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const db = new Database("exams.db");

// Initialize Database
db.exec(`
  CREATE TABLE IF NOT EXISTS exams (
    id TEXT PRIMARY KEY,
    title TEXT,
    description TEXT,
    category TEXT,
    durationMinutes INTEGER,
    price INTEGER,
    questions TEXT,
    type TEXT DEFAULT 'exam',
    videoUrl TEXT,
    files TEXT,
    attachments TEXT
  );

  CREATE TABLE IF NOT EXISTS categories (
    id TEXT PRIMARY KEY,
    name TEXT UNIQUE
  );

  CREATE TABLE IF NOT EXISTS payments (
    id TEXT PRIMARY KEY,
    userId TEXT,
    userName TEXT,
    examId TEXT,
    examTitle TEXT,
    amount INTEGER,
    status TEXT,
    method TEXT,
    planType TEXT,
    phone TEXT,
    date TEXT,
    approvedAt TEXT
  );

  CREATE TABLE IF NOT EXISTS documents (
    id TEXT PRIMARY KEY,
    title TEXT,
    description TEXT,
    fileData TEXT,
    fileName TEXT,
    fileType TEXT,
    price INTEGER,
    date TEXT
  );

  CREATE TABLE IF NOT EXISTS classes (
    id TEXT PRIMARY KEY,
    title TEXT,
    description TEXT,
    type TEXT,
    content TEXT,
    files TEXT,
    date TEXT
  );

  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    name TEXT,
    phone TEXT UNIQUE,
    password TEXT,
    role TEXT DEFAULT 'student',
    createdAt TEXT
  );

  CREATE TABLE IF NOT EXISTS admin_logs (
    id TEXT PRIMARY KEY,
    adminName TEXT,
    action TEXT,
    targetType TEXT,
    targetId TEXT,
    details TEXT,
    timestamp TEXT
  );

  CREATE TABLE IF NOT EXISTS jobs (
    id TEXT PRIMARY KEY,
    title TEXT,
    company TEXT,
    description TEXT,
    requirements TEXT,
    deadline TEXT,
    fileData TEXT,
    date TEXT
  );
`);

// Seed initial data
const count = db.prepare("SELECT COUNT(*) as count FROM exams").get() as any;
if (count.count === 0) {
  // Seed categories
  const initialCategories = ['Driving', 'ICT', 'Language'];
  const insertCat = db.prepare("INSERT OR IGNORE INTO categories (id, name) VALUES (?, ?)");
  initialCategories.forEach(cat => insertCat.run(cat.toLowerCase(), cat));

  const initialExams = [
    {
      id: 'driving-rules-1',
      title: 'Amategeko y\'umuhanda - Igice cya 1',
      description: 'Isuzuma ry\'ibanze ku mategeko y\'umuhanda mu Rwanda.',
      category: 'Driving',
      durationMinutes: 20,
      price: 100,
      questions: JSON.stringify([
        {
          id: 'q1',
          text: 'Icyapa cy\'uruziga gifite rido itukura gisobanura iki?',
          options: ['Icyerekezo gitegetswe', 'Ibibujijwe', 'Icyerekezo cyemewe', 'Ahari akaga'],
          correctAnswer: 1,
        },
        {
          id: 'q2',
          text: 'Umurego w\'umuvuduko ntarengwa mu mujyi ni uwuhe?',
          options: ['40 km/h', '60 km/h', '80 km/h', '100 km/h'],
          correctAnswer: 0,
        }
      ])
    }
  ];

  const insert = db.prepare("INSERT INTO exams (id, title, description, category, durationMinutes, price, questions) VALUES (?, ?, ?, ?, ?, ?, ?)");
  initialExams.forEach(e => insert.run(e.id, e.title, e.description, e.category, e.durationMinutes, e.price, e.questions));
}

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json());

  // API Routes
  app.get("/api/exams", (req, res) => {
    const exams = db.prepare("SELECT * FROM exams").all();
    res.json(exams.map((e: any) => ({ 
      ...e, 
      questions: JSON.parse(e.questions || '[]'),
      files: JSON.parse(e.files || '[]'),
      attachments: JSON.parse(e.attachments || '[]')
    })));
  });

  app.post("/api/exams", (req, res) => {
    const { id, title, description, category, durationMinutes, price, questions, type, videoUrl, files, attachments } = req.body;
    const stmt = db.prepare("INSERT OR REPLACE INTO exams (id, title, description, category, durationMinutes, price, questions, type, videoUrl, files, attachments) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)");
    stmt.run(id, title, description, category, durationMinutes, price, JSON.stringify(questions), type || 'exam', videoUrl || '', JSON.stringify(files || []), JSON.stringify(attachments || []));
    res.json({ success: true });
  });

  app.delete("/api/exams/:id", (req, res) => {
    db.prepare("DELETE FROM exams WHERE id = ?").run(req.params.id);
    res.json({ success: true });
  });

  app.get("/api/categories", (req, res) => {
    const categories = db.prepare("SELECT * FROM categories").all();
    res.json(categories);
  });

  app.post("/api/categories", (req, res) => {
    const { name } = req.body;
    const id = name.toLowerCase().replace(/\s+/g, '-');
    try {
      db.prepare("INSERT INTO categories (id, name) VALUES (?, ?)").run(id, name);
      res.json({ success: true, id });
    } catch (e) {
      res.status(400).json({ error: "Category already exists" });
    }
  });

  app.delete("/api/categories/:id", (req, res) => {
    db.prepare("DELETE FROM categories WHERE id = ?").run(req.params.id);
    res.json({ success: true });
  });

  app.get("/api/payments", (req, res) => {
    const payments = db.prepare("SELECT * FROM payments ORDER BY date DESC").all();
    res.json(payments);
  });

  app.post("/api/payments", (req, res) => {
    const { id, userId, userName, examId, examTitle, amount, method, planType, phone } = req.body;
    const date = new Date().toISOString();
    const stmt = db.prepare("INSERT INTO payments (id, userId, userName, examId, examTitle, amount, status, method, planType, phone, date) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)");
    stmt.run(id, userId, userName, examId, examTitle, amount, 'pending', method, planType || 'single', phone || '', date);
    res.json({ success: true });
  });

  app.patch("/api/payments/:id", (req, res) => {
    const { status, approvedAt } = req.body;
    db.prepare("UPDATE payments SET status = ?, approvedAt = ? WHERE id = ?").run(status, approvedAt || null, req.params.id);
    res.json({ success: true });
  });

  // Documents Routes
  app.get("/api/documents", (req, res) => {
    const docs = db.prepare("SELECT * FROM documents ORDER BY date DESC").all();
    res.json(docs);
  });

  app.post("/api/documents", (req, res) => {
    const { id, title, description, fileData, fileName, fileType, price } = req.body;
    const date = new Date().toISOString();
    db.prepare("INSERT INTO documents (id, title, description, fileData, fileName, fileType, price, date) VALUES (?, ?, ?, ?, ?, ?, ?, ?)").run(id, title, description, fileData, fileName, fileType, price, date);
    res.json({ success: true });
  });

  app.delete("/api/documents/:id", (req, res) => {
    db.prepare("DELETE FROM documents WHERE id = ?").run(req.params.id);
    res.json({ success: true });
  });

  // Classes Routes
  app.get("/api/classes", (req, res) => {
    const classes = db.prepare("SELECT * FROM classes ORDER BY date DESC").all();
    res.json(classes.map((c: any) => ({ ...c, files: JSON.parse(c.files || '[]') })));
  });

  app.post("/api/classes", (req, res) => {
    const { id, title, description, type, content, files } = req.body;
    const date = new Date().toISOString();
    db.prepare("INSERT INTO classes (id, title, description, type, content, files, date) VALUES (?, ?, ?, ?, ?, ?, ?)").run(id, title, description, type, content, JSON.stringify(files || []), date);
    res.json({ success: true });
  });

  app.delete("/api/classes/:id", (req, res) => {
    db.prepare("DELETE FROM classes WHERE id = ?").run(req.params.id);
    res.json({ success: true });
  });

  // Users Routes
  app.get("/api/users", (req, res) => {
    const users = db.prepare("SELECT * FROM users ORDER BY createdAt DESC").all();
    res.json(users);
  });

  app.post("/api/users", (req, res) => {
    const { id, name, phone, password } = req.body;
    const createdAt = new Date().toISOString();
    try {
      db.prepare("INSERT INTO users (id, name, phone, password, createdAt) VALUES (?, ?, ?, ?, ?)").run(id, name, phone, password, createdAt);
      res.json({ success: true });
    } catch (e) {
      res.status(400).json({ error: "User with this phone already exists" });
    }
  });

  app.delete("/api/users/:id", (req, res) => {
    db.prepare("DELETE FROM users WHERE id = ?").run(req.params.id);
    res.json({ success: true });
  });

  // Admin Logs Routes
  app.get("/api/admin/logs", (req, res) => {
    const logs = db.prepare("SELECT * FROM admin_logs ORDER BY timestamp DESC").all();
    res.json(logs);
  });

  app.post("/api/admin/logs", (req, res) => {
    const { id, adminName, action, targetType, targetId, details } = req.body;
    const timestamp = new Date().toISOString();
    db.prepare("INSERT INTO admin_logs (id, adminName, action, targetType, targetId, details, timestamp) VALUES (?, ?, ?, ?, ?, ?, ?)").run(id, adminName, action, targetType, targetId, details, timestamp);
    res.json({ success: true });
  });

  // Jobs Routes
  app.get("/api/jobs", (req, res) => {
    const jobs = db.prepare("SELECT * FROM jobs ORDER BY date DESC").all();
    res.json(jobs.map((j: any) => ({ ...j, requirements: JSON.parse(j.requirements || '[]') })));
  });

  app.post("/api/jobs", (req, res) => {
    const { id, title, company, description, requirements, deadline, fileData } = req.body;
    const date = new Date().toISOString();
    db.prepare("INSERT OR REPLACE INTO jobs (id, title, company, description, requirements, deadline, fileData, date) VALUES (?, ?, ?, ?, ?, ?, ?, ?)").run(id, title, company, description, JSON.stringify(requirements), deadline, fileData, date);
    res.json({ success: true });
  });

  app.delete("/api/jobs/:id", (req, res) => {
    db.prepare("DELETE FROM jobs WHERE id = ?").run(req.params.id);
    res.json({ success: true });
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.join(__dirname, "dist")));
    app.get("*", (req, res) => {
      res.sendFile(path.join(__dirname, "dist", "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
