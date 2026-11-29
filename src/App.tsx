import { useEffect, useMemo, useState } from 'react';
import type { Session as AuthSession } from '@supabase/supabase-js';
import { StoreProvider, useStore } from './lib/store';
import { createLocalAdapter, createSupabaseAdapter, supabase } from './lib/storage';
import { useRoute } from './lib/router';
import { FlowsProvider } from './components/flows';
import { Home } from './pages/Home';
import { Shelf } from './pages/Shelf';
import { BookPage } from './pages/BookPage';
import { AddBook } from './pages/AddBook';
import { Settings } from './pages/Settings';
import { Login } from './pages/Login';

export default function App() {
  if (!supabase) return <LocalApp />;
  return <SupabaseApp />;
}

function LocalApp() {
  const adapter = useMemo(() => createLocalAdapter(), []);
  return (
    <StoreProvider adapter={adapter}>
      <FlowsProvider>
        <Shell storage="local" />
      </FlowsProvider>
    </StoreProvider>
  );
}

function SupabaseApp() {
  const [session, setSession] = useState<AuthSession | null | undefined>(undefined);
  useEffect(() => {
    supabase!.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase!.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);
  const userId = session?.user.id;
  const adapter = useMemo(() => (userId ? createSupabaseAdapter(supabase!) : null), [userId]);

  if (session === undefined) return <div className="boot" aria-busy="true" />;
  if (!session || !adapter) return <Login />;
  return (
    <StoreProvider key={userId} adapter={adapter}>
      <FlowsProvider>
        <Shell storage="supabase" email={session.user.email} />
      </FlowsProvider>
    </StoreProvider>
  );
}

function Shell({ storage, email }: { storage: 'local' | 'supabase'; email?: string }) {
  const route = useRoute();
  const store = useStore();
  const tab = route.name === 'book' ? 'shelf' : route.name;

  return (
    <div className="app">
      <header className="topbar">
        <div className="topbar-inner">
          <a href="#/" className="brand">
            Reading Room
          </a>
          <nav className="nav" aria-label="Main">
            <a href="#/" className={tab === 'home' ? 'on' : ''}>
              Now
            </a>
            <a href="#/shelf" className={tab === 'shelf' ? 'on' : ''}>
              Shelf
            </a>
            <a href="#/add" className={tab === 'add' ? 'on' : ''}>
              Add
            </a>
            <a href="#/settings" className={tab === 'settings' ? 'on' : ''}>
              Data
            </a>
          </nav>
        </div>
      </header>
      <main className="main">
        {store.loadError ? (
          <div className="banner error">
            <p>Your library could not be loaded: {store.loadError}</p>
            <button className="btn small" onClick={() => location.reload()}>
              Try again
            </button>
          </div>
        ) : !store.ready ? (
          <div className="boot" aria-busy="true">
            <p className="muted">Opening your library…</p>
          </div>
        ) : (
          <>
            {store.saveError && (
              <div className="banner error" role="alert">
                <p>A change was not saved: {store.saveError}. Check your connection, then reload to see what is stored.</p>
                <button className="btn small ghost" onClick={store.dismissSaveError}>
                  Dismiss
                </button>
              </div>
            )}
            {route.name === 'home' && <Home />}
            {route.name === 'shelf' && <Shelf tab={route.tab} />}
            {route.name === 'book' && <BookPage id={route.id} />}
            {route.name === 'add' && <AddBook key={location.hash} slot={route.slot} mode={route.mode} />}
            {route.name === 'settings' && <Settings storage={storage} email={email} />}
          </>
        )}
      </main>
    </div>
  );
}
