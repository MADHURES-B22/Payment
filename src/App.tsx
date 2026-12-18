import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  LayoutDashboard,
  LogOut,
  Menu,
  QrCode,
  RotateCcw,
  ShieldCheck,
  Waves,
  Webhook,
  X,
} from 'lucide-react';
import type { AppView, PaymentOrder, SessionRecord } from './types/payment';
import { clearSession, loadValidSession, touchSessionActivity } from './lib/auth';
import { usePaymentStore } from './hooks/usePaymentStore';
import { LoginView } from './components/LoginView';
import { DashboardView } from './components/DashboardView';
import { CreateQrView } from './components/CreateQrView';
import { ActivityView } from './components/ActivityView';
import { WebhookView } from './components/WebhookView';
import { QrModal } from './components/QrModal';

const NAV_ITEMS: Array<{ id: AppView; label: string; icon: typeof LayoutDashboard }> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'create-qr', label: 'Create QR', icon: QrCode },
  { id: 'activity', label: 'Activity', icon: Activity },
  { id: 'webhook', label: 'Webhook', icon: Webhook },
];

const VIEW_TITLES: Record<AppView, { title: string; subtitle: string }> = {
  dashboard: {
    title: 'Overview',
    subtitle: "Live payment QR collections, status breakdown, and today's metrics",
  },
  'create-qr': {
    title: 'Create payment QR',
    subtitle: 'Generate timed collection QR codes with customer details and PNG download',
  },
  activity: {
    title: 'Activity & exports',
    subtitle: 'Search by Order ID, name, or mobile; filter by status/date and export CSV',
  },
  webhook: {
    title: 'Webhook receiver',
    subtitle: 'HMAC-SHA256 signature verification, duplicate protection & amount checks',
  },
};

export function App() {
  const [session, setSession] = useState<SessionRecord | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [sessionNotice, setSessionNotice] = useState<string | null>(null);

  const [activeView, setActiveView] = useState<AppView>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [inspectedOrderId, setInspectedOrderId] = useState<string | null>(null);
  const [webhookTargetOrderId, setWebhookTargetOrderId] = useState<string | null>(null);

  const store = usePaymentStore();

  // Verify stored session on mount and periodically for idle/absolute timeout
  useEffect(() => {
    let active = true;
    const verify = async () => {
      const valid = await loadValidSession();
      if (!active) return;
      setSession((prev) => {
        if (prev && !valid) {
          setSessionNotice('Your staff session expired due to timeout. Please sign in again.');
        }
        return valid;
      });
      setAuthChecked(true);
    };

    void verify();
    const interval = window.setInterval(() => void verify(), 15_000);
    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, []);

  const isAuthenticated = session !== null;

  // Touch idle timer on meaningful user interactions while signed in
  useEffect(() => {
    if (!isAuthenticated) return;
    const refreshActivity = () => {
      touchSessionActivity();
    };
    window.addEventListener('pointerdown', refreshActivity, { passive: true });
    window.addEventListener('keydown', refreshActivity);
    return () => {
      window.removeEventListener('pointerdown', refreshActivity);
      window.removeEventListener('keydown', refreshActivity);
    };
  }, [isAuthenticated]);

  const handleLoginSuccess = useCallback((nextSession: SessionRecord) => {
    setSession(nextSession);
    setSessionNotice(null);
    setActiveView('dashboard');
  }, []);

  const handleLogout = useCallback(() => {
    clearSession();
    setSession(null);
    setMobileMenuOpen(false);
    setSessionNotice('Signed out cleanly.');
  }, []);

  const handleNavigate = useCallback((view: AppView) => {
    setActiveView(view);
    setMobileMenuOpen(false);
  }, []);

  const handleSimulateWebhook = useCallback((orderId: string) => {
    setWebhookTargetOrderId(orderId);
    setActiveView('webhook');
    setMobileMenuOpen(false);
  }, []);

  const inspectedOrder: PaymentOrder | null =
    store.orders.find((o) => o.orderId === inspectedOrderId) ?? null;

  if (!authChecked) {
    return (
      <div className="boot-screen">
        <Waves size={24} />
        <span>Verifying staff session…</span>
      </div>
    );
  }

  if (!session) {
    return <LoginView onLoginSuccess={handleLoginSuccess} sessionNotice={sessionNotice} />;
  }

  const pendingCount = store.orders.filter((o) => o.status === 'Pending').length;
  const viewMeta = VIEW_TITLES[activeView];

  return (
    <div className="app-shell">
      {/* Mobile Backdrop */}
      {mobileMenuOpen && (
        <button
          type="button"
          className="drawer-backdrop"
          aria-label="Close navigation menu"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Tidewell-inspired Left Sidebar */}
      <aside
        className={`sidebar ${mobileMenuOpen ? 'is-open' : ''}`}
        aria-label="Primary sidebar"
      >
        <div className="sidebar__top">
          <div className="brand-lockup">
            <div className="brand-mark" aria-hidden="true">
              <Waves size={18} />
            </div>
            <div>
              <span className="brand-name">TidePay</span>
              <span className="brand-sub">Collections MVP</span>
            </div>
          </div>
          <button
            type="button"
            className="icon-btn mobile-only"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="Close menu"
          >
            <X size={18} />
          </button>
        </div>

        <nav className="sidebar__nav" aria-label="Main navigation">
          <span className="sidebar__section">MAIN MENU</span>
          <ul>
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isCurrent = activeView === item.id;
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    className={`nav-item ${isCurrent ? 'is-active' : ''}`}
                    aria-current={isCurrent ? 'page' : undefined}
                    onClick={() => handleNavigate(item.id)}
                  >
                    <Icon size={17} aria-hidden="true" />
                    <span>{item.label}</span>
                    {item.id === 'activity' && pendingCount > 0 && (
                      <span className="nav-badge tabular-nums">{pendingCount}</span>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        </nav>

        <div className="sidebar__footer">
          <button
            type="button"
            className="nav-item"
            onClick={store.resetDemoData}
            title="Restore initial demo transactions"
          >
            <RotateCcw size={16} aria-hidden="true" />
            <span>Reset demo data</span>
          </button>

          <button type="button" className="nav-item nav-item--danger" onClick={handleLogout}>
            <LogOut size={16} aria-hidden="true" />
            <span>Sign out</span>
          </button>

          <div className="staff-pill-card">
            <div className="avatar avatar--sm">{session.initials}</div>
            <div className="staff-pill-card__info">
              <strong>{session.name}</strong>
              <span>{session.role}</span>
            </div>
          </div>
        </div>
      </aside>

      {/* Main Content Workspace */}
      <div className="main-area">
        <header className="topbar">
          <div className="topbar__left">
            <button
              type="button"
              className="icon-btn mobile-only"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
            >
              <Menu size={20} />
            </button>
            <div className="breadcrumb">
              <span className="breadcrumb__root">TidePay</span>
              <span aria-hidden="true">/</span>
              <span className="breadcrumb__current">{viewMeta.title}</span>
            </div>
          </div>

          <div className="topbar__right">
            <span className="session-pill" title="Active HMAC-verified staff session">
              <ShieldCheck size={14} aria-hidden="true" />
              <span className="hide-xs">{session.role} Session</span>
            </span>
            <button
              type="button"
              className="btn btn--primary btn--sm"
              onClick={() => handleNavigate('create-qr')}
            >
              <QrCode size={15} />
              <span>New QR</span>
            </button>
          </div>
        </header>

        <main className="content-container">
          <div className="page-header">
            <div>
              <h1>{viewMeta.title}</h1>
              <p>{viewMeta.subtitle}</p>
            </div>
          </div>

          {activeView === 'dashboard' && (
            <DashboardView
              orders={store.orders}
              now={store.now}
              onNavigate={handleNavigate}
              onInspectOrder={(o) => setInspectedOrderId(o.orderId)}
              onSimulateWebhook={handleSimulateWebhook}
            />
          )}

          {activeView === 'create-qr' && (
            <CreateQrView
              orders={store.orders}
              staffName={session.name}
              now={store.now}
              onCreateOrder={store.createOrder}
              onSimulateWebhook={handleSimulateWebhook}
            />
          )}

          {activeView === 'activity' && (
            <ActivityView
              orders={store.orders}
              now={store.now}
              onInspectOrder={(o) => setInspectedOrderId(o.orderId)}
              onSimulateWebhook={handleSimulateWebhook}
            />
          )}

          {activeView === 'webhook' && (
            <WebhookView
              key={webhookTargetOrderId ?? 'default'}
              orders={store.orders}
              processedEventIds={store.processedEventIds}
              webhookLogs={store.webhookLogs}
              webhookSecret={store.webhookSecret}
              onChangeSecret={store.setWebhookSecret}
              initialOrderId={webhookTargetOrderId}
              onSubmitWebhook={store.submitWebhook}
            />
          )}
        </main>
      </div>

      {/* Bottom Tab Bar for Mobile Phones */}
      <nav className="mobile-bottom-nav" aria-label="Mobile quick navigation">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isCurrent = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              className={`mobile-tab ${isCurrent ? 'is-active' : ''}`}
              aria-current={isCurrent ? 'page' : undefined}
              onClick={() => handleNavigate(item.id)}
            >
              <Icon size={18} aria-hidden="true" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      <QrModal
        order={inspectedOrder}
        now={store.now}
        onClose={() => setInspectedOrderId(null)}
        onSimulateWebhook={handleSimulateWebhook}
      />
    </div>
  );
}

export default App;
