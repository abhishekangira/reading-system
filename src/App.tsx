import { useEffect, useMemo, useRef, useState } from 'react';
import type { Session as AuthSession } from '@supabase/supabase-js';
import { StoreProvider } from './lib/store';
import { useStore } from './lib/storeContext';
import { createLocalAdapter, createSupabaseAdapter, supabase } from './lib/storage';
import { go, useRoute } from './lib/router';
import { useSwipe, usePullToRefresh, haptic } from './lib/gestures';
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
  const mainRef = useRef<HTMLElement>(null);
  const ptrRef = useRef<HTMLDivElement>(null);
  const ptr = usePullToRefresh(mainRef, ptrRef, () => store.refresh(), store.ready && !store.loadError);

  // Swipe in from the left edge to go back from a book or the add form, like a native app.
  const canGoBack = route.name === 'book' || route.name === 'add' || route.name === 'settings';
  useSwipe(mainRef, {
    fromLeftEdge: 28,
    enabled: canGoBack,
    onRight: () => {
      haptic();
      if (history.length > 1) history.back();
      else go(route.name === 'book' ? '#/shelf' : '#/');
    },
  });

  return (
    <div className="app">
      <header className="topbar">
        <div className="topbar-inner">
          <a href="#/" className="brand">
            Reading Room
          </a>
          <nav className="nav" aria-label="Main">
            <a href="#/" className={tab === 'home' ? 'on' : ''} onClick={() => haptic(5)}>
              Now
            </a>
            <a href="#/shelf" className={tab === 'shelf' ? 'on' : ''} onClick={() => haptic(5)}>
              Shelf
            </a>
            <a href="#/add" className={tab === 'add' ? 'on' : ''} onClick={() => haptic(5)}>
              Add
            </a>
            <a href="#/settings" className={tab === 'settings' ? 'on' : ''} onClick={() => haptic(5)}>
              Data
            </a>
          </nav>
        </div>
      </header>
      <div className={`ptr ${ptr.refreshing ? 'spinning' : ''}`} ref={ptrRef} role="status" aria-label={ptr.refreshing ? 'Refreshing' : undefined}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
          <path d="M20 12a8 8 0 1 1-2.34-5.66" />
          <path d="M20 4v4h-4" />
        </svg>
      </div>
      <main className="main" ref={mainRef}>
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
            <div className="page-enter" key={route.name === 'book' ? `book-${route.id}` : route.name}>
            {route.name === 'home' && <Home />}
            {route.name === 'shelf' && <Shelf tab={route.tab} />}
            {route.name === 'book' && <BookPage id={route.id} />}
            {route.name === 'add' && <AddBook key={location.hash} slot={route.slot} mode={route.mode} />}
            {route.name === 'settings' && <Settings storage={storage} email={email} />}
            </div>
          </>
        )}
      </main>
    </div>
  );
}
