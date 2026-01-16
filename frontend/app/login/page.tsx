"use client";
import React, { useState } from 'react';

const API_BASE = process.env.NEXT_PUBLIC_API_BASE || 'http://localhost:5000';

function getApiBase() {
  try {
    return process.env.NEXT_PUBLIC_API_BASE || `${window.location.protocol}//${window.location.hostname}:5000`;
  } catch (e) {
    return API_BASE;
  }
}

export default function LoginPage() {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<{username?: string; password?: string}>({});

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    // basic inline validation
    const fe: {username?: string; password?: string} = {};
    if (!username.trim()) fe.username = 'Username is required';
    if (!password) fe.password = 'Password is required';
    setFieldErrors(fe);
    if (Object.keys(fe).length) return;
    try {
      setLoading(true);
      const base = getApiBase();
      const res = await fetch(`${base}/auth/login`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password })
      });
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        throw new Error(j.error || 'login failed');
      }
      const j = await res.json();
      localStorage.setItem('token', j.token);
      window.location.href = '/';
    } catch (err: any) {
      setError(err.message || 'error');
    }
    finally {
      setLoading(false);
    }
  }

  return (
    <main className="auth-page">
      <div className="auth-card">
        <h1 className="auth-title">Login</h1>
        <form onSubmit={submit} className="auth-form" noValidate>
          <div className="input-row">
            <input aria-label="username" autoFocus className="auth-input" value={username} onChange={(e)=>{ setUsername(e.target.value); setFieldErrors({...fieldErrors, username: undefined}); }} placeholder="Username" />
            {fieldErrors.username && <div className="auth-field-error">{fieldErrors.username}</div>}
          </div>

          <div className="input-row" style={{position:'relative'}}>
            <input aria-label="password" className="auth-input" value={password} onChange={(e)=>{ setPassword(e.target.value); setFieldErrors({...fieldErrors, password: undefined}); }} type={showPassword ? 'text' : 'password'} placeholder="Password" style={{paddingRight:44}} />
            <button type="button" aria-label={showPassword ? 'Hide password' : 'Show password'} className="password-toggle" onClick={()=>setShowPassword(s=>!s)}>{showPassword ? 'Hide' : 'Show'}</button>
            {fieldErrors.password && <div className="auth-field-error">{fieldErrors.password}</div>}
          </div>

          <button className="auth-button" type="submit" disabled={loading}>{loading ? 'Signing in...' : 'Login'}</button>
          {error && <div className="auth-error">{error}</div>}
        </form>
        <div className="auth-footer">New here? <a className="auth-link" href="/register">Register</a></div>
      </div>
    </main>
  );
}
