import { useCallback, useLayoutEffect, useState } from 'react';
import { loadAuth, saveAuth, authApi, LOCAL_MODE, LOCAL_AUTH } from './lib/store.js';
import { useUserData } from './hooks/useUserData.js';
import { IconTrain, IconCalc, IconChart, IconUser } from './components/Icons.jsx';
import Auth from './screens/Auth.jsx';
import Train from './screens/Train.jsx';
import Meeting from './screens/Meeting.jsx';
import Dashboard from './screens/Dashboard.jsx';
import { SegThumb } from './components/Motion.jsx';
import Account from './screens/Account.jsx';

const TABS = [
  { id: 'train', label: 'Treinar', Icon: IconTrain },
  { id: 'meeting', label: 'Reunião', Icon: IconCalc },
  { id: 'dashboard', label: 'Painel', Icon: IconChart },
  { id: 'account', label: 'Conta', Icon: IconUser },
];

export default function App() {
  const [auth, setAuth] = useState(() => (LOCAL_MODE ? LOCAL_AUTH : loadAuth()));

  const onAuth = (a) => {
    saveAuth(a);
    setAuth(a);
  };

  if (!auth) return <Auth onAuth={onAuth} />;
  return <Shell key={auth.user.id} auth={auth} onLogout={() => onAuth(null)} />;
}

function Shell({ auth, onLogout }) {
  const [tab, setTab] = useState('train');
  const [immersive, setImmersive] = useState(false);
  const [expired, setExpired] = useState(false);
  const onUnauthorized = useCallback(() => setExpired(true), []);
  const data = useUserData(auth, onUnauthorized);

  const logout = async () => {
    await authApi.logout(auth.token);
    onLogout();
  };

  const syncState = data.sync.status === 'syncing' ? 'syncing'
    : data.sync.status === 'offline' ? 'offline'
      : data.sync.status === 'error' ? 'error'
        : data.pending > 0 ? 'pending' : 'ok';
  const syncLabel = {
    syncing: 'Sincronizando',
    offline: data.pending ? `Offline · ${data.pending} pendente${data.pending > 1 ? 's' : ''}` : 'Offline',
    error: 'Erro de sincronização',
    pending: `${data.pending} pendente${data.pending > 1 ? 's' : ''}`,
    ok: 'Sincronizado',
  }[syncState];

  useLayoutEffect(() => { window.scrollTo(0, 0); }, [tab]);

  const current = TABS.find((t) => t.id === tab);

  return (
    <div className="app" data-immersive={immersive}>
      <main>
        {!immersive && (
          <header className="page-head">
            <h1 key={tab} className="large-title title-enter">{current.label}</h1>
            {!LOCAL_MODE && (
              <button type="button" className="status-pill" data-state={syncState} onClick={data.syncNow} aria-label={`${syncLabel}. Sincronizar agora`}>
                <span className="dot" aria-hidden="true" />
                {syncLabel}
              </button>
            )}
          </header>
        )}
        {expired && (
          <div className="alert alert-err" style={{ marginBottom: 16 }}>
            Sua sessão foi encerrada no servidor. Seus dados locais estão preservados.{' '}
            <button type="button" className="btn-link" onClick={onLogout}>Entrar novamente</button>
          </div>
        )}
        {!data.ready ? (
          <p className="muted">Carregando…</p>
        ) : (
          <div key={tab} className="page-enter">
            {tab === 'train' ? (
              <Train data={data} onImmersive={setImmersive} />
            ) : tab === 'meeting' ? (
              <Meeting />
            ) : tab === 'dashboard' ? (
              <Dashboard data={data} onTrain={() => setTab('train')} />
            ) : (
              <Account auth={auth} data={data} onLogout={logout} />
            )}
          </div>
        )}
      </main>

      <nav className="tabbar" aria-label="Seções">
        <SegThumb selector='[aria-current="page"]' />
        {TABS.map(({ id, label, Icon }) => (
          <button key={id} type="button" aria-current={tab === id ? 'page' : undefined} onClick={() => setTab(id)}>
            <Icon filled={tab === id} />
            {label}
          </button>
        ))}
      </nav>
    </div>
  );
}
