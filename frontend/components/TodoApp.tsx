"use client";
import React, { useEffect, useState } from "react";

type Todo = {
  id: string;
  text: string;
  completed: boolean;
  createdAt: number;
};

function genId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

const API_BASE = process.env.NEXT_PUBLIC_API_BASE || 'http://localhost:5000';

function getApiBase() {
  try {
    return process.env.NEXT_PUBLIC_API_BASE || `${window.location.protocol}//${window.location.hostname}:5000`;
  } catch (e) {
    return API_BASE;
  }
}
import ConfirmModal from './ConfirmModal';

export default function TodoApp() {
  const [todos, setTodos] = useState<Todo[]>([]);
  const [text, setText] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [confirmTarget, setConfirmTarget] = useState<string | null>(null);

  // load from API
  useEffect(() => {
    const token = localStorage.getItem('token');
    if (!token) {
      window.location.href = '/login';
      return;
    }
    let mounted = true;
    const base = getApiBase();
    fetch(`${base}/todos`, { headers: { Authorization: `Bearer ${token}` } }).then(async (r) => {
      if (r.status === 401) {
        localStorage.removeItem('token');
        window.location.href = '/login';
        return;
      }
      if (!r.ok) throw new Error('failed to load');
      const data: Todo[] = await r.json();
      if (mounted) setTodos(data);
    }).catch((e) => {
      console.error('fetch todos failed', e);
      setErrorMessage('Failed to load todos');
    });
    return () => { mounted = false; };
  }, []);

  async function addTodo(e?: React.FormEvent) {
    e?.preventDefault();
    const t = text.trim();
    if (!t) return;
    try {
      setErrorMessage(null);
      const token = localStorage.getItem('token');
      const base = getApiBase();
      const res = await fetch(`${base}/todos`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ text: t })
      });
      if (res.status === 401) { localStorage.removeItem('token'); window.location.href = '/login'; return; }
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        throw new Error(j.error || 'create failed');
      }
      const created: Todo = await res.json();
      setTodos((s) => [created, ...s]);
      setText("");
    } catch (err: any) {
      console.error('add todo failed', err);
      setErrorMessage(err.message || 'Add todo failed');
    }
  }

  async function toggleDone(id: string) {
    const curr = todos.find(t => t.id === id);
    if (!curr) return;
    try {
      setErrorMessage(null);
      const token = localStorage.getItem('token');
      const base = getApiBase();
      const res = await fetch(`${base}/todos/${id}`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ completed: !curr.completed })
      });
      if (res.status === 401) { localStorage.removeItem('token'); window.location.href = '/login'; return; }
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        throw new Error(j.error || 'update failed');
      }
      const updated: Todo = await res.json();
      setTodos((s) => s.map(t => t.id === id ? updated : t));
    } catch (err: any) {
      console.error('toggle failed', err);
      setErrorMessage(err.message || 'Update failed');
    }
  }

  async function deleteTodo(id: string) {
    try {
      setErrorMessage(null);
      const token = localStorage.getItem('token');
      const base = getApiBase();
      const res = await fetch(`${base}/todos/${id}`, { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } });
      if (res.status === 401) { localStorage.removeItem('token'); window.location.href = '/login'; return; }
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        throw new Error(j.error || 'delete failed');
      }
      setTodos((s) => s.filter(x => x.id !== id));
    } catch (err: any) {
      console.error('delete failed', err);
      setErrorMessage(err.message || 'Delete failed');
    }
  }

  function requestDelete(id: string) {
    setConfirmTarget(id);
    setConfirmOpen(true);
  }

  function cancelConfirm() {
    setConfirmOpen(false);
    setConfirmTarget(null);
  }

  function confirmAndDelete() {
    if (confirmTarget) deleteTodo(confirmTarget);
    cancelConfirm();
  }

  function startEdit(id: string) {
    const t = todos.find(x => x.id === id);
    if (!t) return;
    setEditingId(id);
    setEditingText(t.text);
  }

  function cancelEdit() {
    setEditingId(null);
    setEditingText("");
  }

  async function saveEdit(id: string) {
    const t = editingText.trim();
    if (!t) return;
    try {
      setErrorMessage(null);
      const token = localStorage.getItem('token');
      const base = getApiBase();
      const res = await fetch(`${base}/todos/${id}`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ text: t })
      });
      if (res.status === 401) { localStorage.removeItem('token'); window.location.href = '/login'; return; }
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        throw new Error(j.error || 'update failed');
      }
      const updated: Todo = await res.json();
      setTodos((s) => s.map(x => x.id === id ? updated : x));
      cancelEdit();
    } catch (err) {
      console.error('save edit failed', err);
      setErrorMessage((err as any).message || 'Save failed');
    }
  }

  function logout() {
    // clear token + storage, clear caches and cookies to avoid stale auth data
    try {
      localStorage.removeItem('token');
      localStorage.clear();
      sessionStorage.clear();
      if (typeof window !== 'undefined' && 'caches' in window) {
        caches.keys().then(names => Promise.all(names.map(n => caches.delete(n)))).catch(() => {});
      }
      // clear cookies
      document.cookie.split(';').forEach(function(c) {
        const eqPos = c.indexOf('=');
        const name = eqPos > -1 ? c.substr(0, eqPos).trim() : c.trim();
        if (name) document.cookie = name + '=; Max-Age=0; path=/;';
      });
    } catch (e) {
      console.warn('logout cleanup failed', e);
    } finally {
      window.location.replace('/login');
    }
  }

  return (
    <section className="todo-container">
      <div style={{display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:12}}>
        <h1 className="todo-title">Todo List</h1>
        <div style={{display:'flex', gap:8}}>
          <button onClick={logout} style={{padding:'6px 10px'}}>Logout</button>
        </div>
      </div>
      {errorMessage && <div style={{background:'#fee2e2',color:'#991b1b',padding:8,borderRadius:6,marginBottom:8}}>{errorMessage}</div>}

      <form className="todo-form" onSubmit={addTodo}>
        <input
          className="todo-input"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Add a todo"
          aria-label="New todo"
        />
        <button className="todo-add" type="submit">
          Add
        </button>
      </form>

      <ul className="todo-list">
        {todos.length === 0 && <li className="todo-empty">No todos yet</li>}
        {todos.map((t) => (
          <li key={t.id} className={`todo-item ${t.completed ? "completed" : ""}`}>
            {editingId === t.id ? (
              <>
                <input
                  className="todo-input"
                  value={editingText}
                  onChange={(e) => setEditingText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') saveEdit(t.id);
                    if (e.key === 'Escape') cancelEdit();
                  }}
                  autoFocus
                />
                <div style={{display:'flex', gap:8}}>
                  <button className="todo-action" onClick={() => saveEdit(t.id)}>Save</button>
                  <button className="todo-action" onClick={cancelEdit}>Cancel</button>
                </div>
              </>
            ) : (
              <>
                <span className="todo-text">{t.text}</span>
                <div style={{display:'flex', gap:8}}>
                  <button className="todo-action" onClick={() => toggleDone(t.id)}>
                    {t.completed ? "Undo" : "Complete"}
                  </button>
                  <button className="todo-action" onClick={() => startEdit(t.id)}>Edit</button>
                  <button className="todo-action" onClick={() => requestDelete(t.id)} style={{background:'#ef4444'}}>
                    Delete
                  </button>
                </div>
              </>
            )}
          </li>
        ))}
      </ul>
      <ConfirmModal open={confirmOpen} title="Delete todo" message="Delete this todo permanently?" onConfirm={confirmAndDelete} onCancel={cancelConfirm} />
    </section>
  );
}
