import { useState } from 'react';
import { authApi } from '../lib/store.js';
import { SegThumb } from '../components/Motion.jsx';
import { Logo } from '../components/Icons.jsx';

export default function Auth({ onAuth }) {
  const [mode, setMode] = useState('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const res = mode === 'login' ? await authApi.login(email, password) : await authApi.register(email, password);
      onAuth(res);
    } catch (err) {
      setError(err.status === 0
        ? 'Sem conexão. O primeiro acesso precisa de internet; depois o app funciona offline.'
        : err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth">
      <div className="card">
        <div className="brand">
          <Logo />
          <div>
            Cálculo Ágil
            <small>Cálculo mental para negócios</small>
          </div>
        </div>
        <div className="segmented" style={{ marginBottom: 16 }}>
          <SegThumb />
          <button type="button" aria-pressed={mode === 'login'} onClick={() => setMode('login')}>Entrar</button>
          <button type="button" aria-pressed={mode === 'register'} onClick={() => setMode('register')}>Criar conta</button>
        </div>
        <form onSubmit={submit}>
          <label className="field">
            <span>Email</span>
            <input className="input" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          <label className="field">
            <span>Senha</span>
            <input
              className="input" type="password" required minLength={mode === 'register' ? 8 : undefined}
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              value={password} onChange={(e) => setPassword(e.target.value)}
            />
          </label>
          {mode === 'register' && <p className="small muted" style={{ marginTop: -4 }}>Mínimo de 8 caracteres.</p>}
          {error && <div className="alert alert-err" role="alert" style={{ marginBottom: 12 }}>{error}</div>}
          <button className="btn btn-primary btn-block" type="submit" disabled={busy}>
            {busy ? 'Aguarde…' : mode === 'login' ? 'Entrar' : 'Criar conta'}
          </button>
        </form>
        <p className="small muted" style={{ marginTop: 16, marginBottom: 0 }}>
          Você permanece conectado neste dispositivo. Treinos feitos offline são sincronizados quando a conexão voltar.
        </p>
      </div>
    </div>
  );
}
