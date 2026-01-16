const express = require("express");
const cors = require("cors");
const mysql = require("mysql2");
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const app = express();
app.use(cors());
app.use(express.json());

const db = mysql.createConnection({
  host: "localhost",
  user: "appuser",
  password: "password123",
  database: "formdb"
});

db.connect(err => {
  if (err) {
    console.error("MySQL connection failed:", err);
  } else {
    console.log("MySQL connected ✅");

    // ensure users table
    const createUsers = `
      CREATE TABLE IF NOT EXISTS users (
        id VARCHAR(64) PRIMARY KEY,
        username VARCHAR(255) NOT NULL UNIQUE,
        password VARCHAR(255) NOT NULL,
        createdAt BIGINT NOT NULL
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `;

    // ensure todos table with user association
    const createTodos = `
      CREATE TABLE IF NOT EXISTS todos (
        id VARCHAR(64) PRIMARY KEY,
        userId VARCHAR(64) NOT NULL,
        text TEXT NOT NULL,
        completed TINYINT(1) NOT NULL DEFAULT 0,
        createdAt BIGINT NOT NULL,
        FOREIGN KEY (userId) REFERENCES users(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `;

    db.query(createUsers, (err) => {
      if (err) console.error('Failed to ensure users table:', err);
      db.query(createTodos, (err2) => {
        if (err2) console.error('Failed to ensure todos table:', err2);
      });
    });
    // run a quick migration: if todos exists but missing userId column, add it
    const checkColSql = `SELECT COUNT(*) AS cnt FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=? AND TABLE_NAME='todos' AND COLUMN_NAME='userId'`;
    db.query(checkColSql, [db.config.database], (err, rows) => {
      if (err) return console.error('Failed to check todos columns:', err);
      const cnt = rows && rows[0] && (rows[0].cnt || rows[0].CNT || Object.values(rows[0])[0]) ? Number(rows[0].cnt || rows[0].CNT || Object.values(rows[0])[0]) : 0;
      if (cnt === 0) {
        db.query('ALTER TABLE todos ADD COLUMN userId VARCHAR(64) NULL', (err2) => {
          if (err2) console.error('Failed to alter todos table to add userId column:', err2);
          else console.log('Added userId column to todos');
        });
      }
    });
  }
});

const JWT_SECRET = process.env.JWT_SECRET || 'dev-secret';

function authMiddleware(req, res, next) {
  const auth = req.headers.authorization;
  if (!auth || !auth.startsWith('Bearer ')) return res.status(401).json({ error: 'Unauthorized' });
  const token = auth.split(' ')[1];
  try {
    const payload = jwt.verify(token, JWT_SECRET);
    req.userId = payload.id;
    next();
  } catch (e) {
    return res.status(401).json({ error: 'Invalid token' });
  }
}

// Register
app.post('/auth/register', async (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) return res.status(400).json({ error: 'username and password required' });
  try {
    const [rows] = await new Promise((resolve, reject) => db.query('SELECT id FROM users WHERE username=?', [username], (e, r) => e ? reject(e) : resolve([r])));
    if (rows && rows.length > 0) return res.status(409).json({ error: 'username taken' });
    const id = Date.now().toString(36) + Math.random().toString(36).slice(2,6);
    const hashed = await bcrypt.hash(password, 10);
    const createdAt = Date.now();
    db.query('INSERT INTO users (id, username, password, createdAt) VALUES (?,?,?,?)', [id, username, hashed, createdAt], (err) => {
        if (err) {
          console.error('Register DB insert failed for username=', username, err);
          if (err && err.code === 'ER_DUP_ENTRY') {
            return res.status(409).json({ error: 'username taken', details: err.code });
          }
          return res.status(500).json({ error: 'DB insert failed', details: err.code || err.message });
        }
        const token = jwt.sign({ id, username }, JWT_SECRET, { expiresIn: '7d' });
        res.json({ token, user: { id, username, createdAt } });
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'server error' });
  }
});

// Login
app.post('/auth/login', (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) return res.status(400).json({ error: 'username and password required' });
  db.query('SELECT * FROM users WHERE username=?', [username], async (err, rows) => {
    if (err) return res.status(500).json({ error: 'DB error', details: err });
    if (!rows || rows.length === 0) return res.status(401).json({ error: 'invalid credentials' });
    const user = rows[0];
    const match = await bcrypt.compare(password, user.password);
    if (!match) return res.status(401).json({ error: 'invalid credentials' });
    const token = jwt.sign({ id: user.id, username: user.username }, JWT_SECRET, { expiresIn: '7d' });
    res.json({ token, user: { id: user.id, username: user.username, createdAt: Number(user.createdAt) } });
  });
});

// GET all todos for authenticated user
app.get('/todos', authMiddleware, (req, res) => {
  db.query('SELECT * FROM todos WHERE userId=? ORDER BY createdAt DESC', [req.userId], (err, results) => {
    if (err) return res.status(500).json({ error: 'DB error', details: err });
    const mapped = results.map(r => ({ id: r.id, text: r.text, completed: !!r.completed, createdAt: Number(r.createdAt) }));
    res.json(mapped);
  });
});

// Create a todo
app.post('/todos', authMiddleware, (req, res) => {
  const { text, id, createdAt } = req.body;
  if (!text || typeof text !== 'string') return res.status(400).json({ error: 'text is required' });
  const todoId = id || (Date.now().toString(36) + Math.random().toString(36).slice(2, 6));
  const created = createdAt || Date.now();
  db.query('INSERT INTO todos (id, userId, text, completed, createdAt) VALUES (?,?,?,?,?)', [todoId, req.userId, text, 0, created], (err) => {
    if (err) return res.status(500).json({ error: 'DB insert failed', details: err });
    res.json({ id: todoId, text, completed: false, createdAt: created });
  });
});

// Update a todo (partial) - supports toggling completed and updating text
app.patch('/todos/:id', (req, res) => {
  const { id } = req.params;
  const { completed, text } = req.body;
  const updates = [];
  const vals = [];
  if (typeof completed !== 'undefined') { updates.push('completed=?'); vals.push(completed ? 1 : 0); }
  if (typeof text !== 'undefined') { updates.push('text=?'); vals.push(text); }
  if (updates.length === 0) return res.status(400).json({ error: 'nothing to update' });
  vals.push(id);
  const sql = `UPDATE todos SET ${updates.join(', ')} WHERE id=? AND userId=?`;
  vals.push(req.userId);
  db.query(sql, vals, (err) => {
    if (err) return res.status(500).json({ error: 'DB update failed', details: err });
    db.query('SELECT * FROM todos WHERE id=? AND userId=?', [id, req.userId], (err2, rows) => {
      if (err2) return res.status(500).json({ error: 'DB select failed', details: err2 });
      if (!rows || rows.length === 0) return res.status(404).json({ error: 'not found' });
      const r = rows[0];
      res.json({ id: r.id, text: r.text, completed: !!r.completed, createdAt: Number(r.createdAt) });
    });
  });
});

// Delete a todo
app.delete('/todos/:id', authMiddleware, (req, res) => {
  const { id } = req.params;
  db.query('DELETE FROM todos WHERE id=? AND userId=?', [id, req.userId], (err, result) => {
    if (err) return res.status(500).json({ error: 'DB delete failed', details: err });
    if (result.affectedRows === 0) return res.status(404).json({ error: 'not found or not owned' });
    res.json({ success: true, id });
  });
});

app.listen(5000, () => {
  console.log("Server running on http://localhost:5000");
});
