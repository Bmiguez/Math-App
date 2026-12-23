import { useEffect, useState } from 'react';
import { Logo } from '../components/Icons.jsx';
import { LOCAL_MODE } from '../lib/store.js';

const dateTime = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' });

export default function Account({ auth, data, onLogout }) {
  const [installPrompt, setInstallPrompt] = useState(null);
  const [confirming, setConfirming] = useState(false);

  useEffect(() => {
    const onPrompt = (e) => {
      e.preventDefault();
      setInstallPrompt(e);
    };
    window.addEventListener('beforeinstallprompt', onPrompt);
    return () => window.removeEventListener('beforeinstallprompt', onPrompt);
  }, []);

  // Leaving with unsynced sessions needs an explicit second step.
  const logout = () => {
    if (data.pending > 0 && !confirming) {
      setConfirming(true);
      return;
    }
    onLogout();
  };

  const status = {
    ok: 'Tudo sincronizado', syncing: 'Sincronizando…', offline: 'Sem conexão — os dados ficam salvos no dispositivo',
    error: `Erro: ${data.sync.message}`, idle: 'Aguardando',
  }[data.sync.status];

  if (LOCAL_MODE) {
    return (
      <div className="stack">
        <div className="card">
          <div className="brand" style={{ marginBottom: 14 }}>
            <Logo />
            <div>Cálculo Ágil<small>Versão sem login</small></div>
          </div>
          <p className="small" style={{ marginBottom: 0 }}>
            Seu nível, suas sessões e sua meta ficam salvos neste navegador ({data.sessions.length} sessões até agora).
            Não há sincronização entre aparelhos, e limpar os dados do navegador apaga o histórico.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="stack">
      <div className="card">
        <h2 style={{ marginBottom: 4, overflowWrap: 'anywhere' }}>{auth.user.email}</h2>
        <p className="small muted" style={{ margin: 0 }}>Conectado neste dispositivo até você sair.</p>
      </div>

      <div className="card">
        <h2>Sincronização</h2>
        <table>
          <tbody>
            <tr><td className="muted">Status</td><td className="r">{status}</td></tr>
            <tr><td className="muted">Sessões pendentes</td><td className="r">{data.pending}</td></tr>
            <tr><td className="muted">Sessões salvas</td><td className="r">{data.sessions.length}</td></tr>
            <tr><td className="muted">Última sincronização</td><td className="r">{data.profile.lastSyncAt ? dateTime.format(data.profile.lastSyncAt) : '—'}</td></tr>
          </tbody>
        </table>
        <button type="button" className="btn btn-block" style={{ marginTop: 12 }} onClick={data.syncNow} disabled={data.sync.status === 'syncing'}>
          Sincronizar agora
        </button>
      </div>

      <div className="card">
        <h2>Usar como aplicativo</h2>
        <p className="small muted" style={{ marginTop: -6 }}>
          Instale na tela inicial para abrir em um toque durante reuniões. O app funciona sem internet.
        </p>
        {installPrompt ? (
          <button type="button" className="btn btn-primary btn-block" onClick={async () => { installPrompt.prompt(); await installPrompt.userChoice; setInstallPrompt(null); }}>
            Instalar aplicativo
          </button>
        ) : (
          <p className="small" style={{ marginBottom: 0 }}>
            iPhone: Safari → Compartilhar → Adicionar à Tela de Início. Android: menu do Chrome → Instalar app.
          </p>
        )}
      </div>

      {confirming ? (
        <div className="card" role="alert">
          <p className="small" style={{ marginTop: 0 }}>
            {data.pending} {data.pending > 1 ? 'sessões ainda não foram sincronizadas' : 'sessão ainda não foi sincronizada'}.
            Elas ficam salvas neste dispositivo e são enviadas no próximo login.
          </p>
          <div className="confirm-row">
            <button type="button" className="btn" onClick={() => setConfirming(false)}>Cancelar</button>
            <button type="button" className="btn btn-destructive" onClick={onLogout}>Sair mesmo assim</button>
          </div>
        </div>
      ) : (
        <button type="button" className="btn btn-block btn-destructive" onClick={logout}>Sair</button>
      )}
    </div>
  );
}
