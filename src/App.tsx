import { useCallback, useEffect, useState } from 'react';
import {
  LayoutDashboard,
  Users,
  PlusCircle,
  UserCheck,
  BookUser,
  LogOut,
  Menu,
  X,
  Lock,
} from 'lucide-react';
import type { ClientFiltersState, ClientItem, DashboardData, User } from './types';
import { apiFetch, getStoredToken, setStoredToken } from './lib/api';
import { LoginView } from './components/LoginView';
import { AdminPortalView } from './components/AdminPortalView';
import { CommercialRadarBanner } from './components/CommercialRadarBanner';
import { DashboardView } from './components/DashboardView';
import { ClientsView } from './components/ClientsView';
import { NewSaleWizard } from './components/NewSaleWizard';
import { CodeudoresView } from './components/CodeudoresView';
import { ReferenciasView } from './components/ReferenciasView';
import { ClientDetailDrawer } from './components/ClientDetailDrawer';

type AdvisorTab = 'dashboard' | 'clients' | 'new-sale' | 'codeudores' | 'referencias';

const DEFAULT_FILTERS: ClientFiltersState = {
  search: '',
  barrio: 'all',
  cumple_mes: 'all',
  genero: 'all',
  es_mama: false,
  es_papa: false,
  paga_hoy: false,
  acaba_pronto: 'all',
  estado_credito: 'all',
};

export function App() {
  const [user, setUser] = useState<User | null>(null);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [activeTab, setActiveTab] = useState<AdvisorTab>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [allClients, setAllClients] = useState<ClientItem[]>([]);
  const [filters, setFilters] = useState<ClientFiltersState>(DEFAULT_FILTERS);
  const [selectedClientId, setSelectedClientId] = useState<number | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);
  const [toast, setToast] = useState('');

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3500);
  };

  useEffect(() => {
    const token = getStoredToken();
    if (!token) {
      setCheckingAuth(false);
      return;
    }
    apiFetch<{ user: User }>('/api/auth/me')
      .then((res) => setUser(res.user))
      .catch(() => {
        setStoredToken(null);
        setUser(null);
      })
      .finally(() => setCheckingAuth(false));
  }, []);

  const loadAdvisorData = useCallback(() => {
    if (!user || user.role !== 'asesor') return;
    Promise.all([
      apiFetch<DashboardData>('/api/dashboard'),
      apiFetch<{ items: ClientItem[] }>('/api/clients'),
    ])
      .then(([dashRes, clientsRes]) => {
        setDashboard(dashRes);
        setAllClients(clientsRes.items);
      })
      .catch(console.error);
  }, [user]);

  useEffect(() => {
    if (user?.role === 'asesor') {
      loadAdvisorData();
    }
  }, [user, refreshTick, loadAdvisorData]);

  const handleLogout = () => {
    setStoredToken(null);
    setUser(null);
    setDashboard(null);
    setAllClients([]);
    setSelectedClientId(null);
    setFilters(DEFAULT_FILTERS);
    setActiveTab('dashboard');
  };

  const triggerRefresh = () => setRefreshTick((t) => t + 1);

  const applyFilterPreset = (partial: Partial<ClientFiltersState>) => {
    setFilters({ ...DEFAULT_FILTERS, ...partial });
    setActiveTab('clients');
  };

  if (checkingAuth) {
    return (
      <div className="min-h-screen bg-[#F6F4EF] flex items-center justify-center">
        <div className="font-mono text-xs uppercase tracking-[0.14em] text-[#5E5B53]">
          Iniciando SG Gestión de Clientes...
        </div>
      </div>
    );
  }

  if (!user) {
    return <LoginView onSuccess={(u) => setUser(u)} />;
  }

  if (user.role === 'admin') {
    return <AdminPortalView user={user} onLogout={handleLogout} />;
  }

  const navItems: Array<{ id: AdvisorTab; label: string; icon: typeof LayoutDashboard; badge?: number }> = [
    { id: 'dashboard', label: 'Resumen y Analítica', icon: LayoutDashboard },
    { id: 'clients', label: 'Clientes y Filtros', icon: Users, badge: dashboard?.kpis.total_clients },
    { id: 'new-sale', label: 'Registrar Venta', icon: PlusCircle },
    {
      id: 'codeudores',
      label: 'Codeudores',
      icon: UserCheck,
      badge: dashboard?.kpis.codeudores_prospects,
    },
    { id: 'referencias', label: 'Referencias', icon: BookUser, badge: dashboard?.kpis.referencias_total },
  ];

  const SidebarContent = (
    <div className="flex flex-col h-full">
      <div className="p-5 border-b border-[#2B2A27]">
        <div className="flex items-center justify-between">
          <div className="font-display text-xl font-semibold text-[#F6F4EF] tracking-[-0.02em] leading-tight">
            SG Gestión de Clientes
          </div>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="lg:hidden p-1.5 text-[#9A9589] hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="mt-2 inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.12em] text-[#5CD6B0] bg-[#1E2E28] border border-[#2B4E42] px-2 py-0.5 rounded-[3px]">
          <Lock className="w-3 h-3" /> Espacio Privado Asesor
        </div>
      </div>

      <nav className="p-3 space-y-1 flex-1">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setActiveTab(item.id);
                setMobileMenuOpen(false);
              }}
              className={`w-full flex items-center justify-between px-3 py-2.5 rounded-[5px] text-sm font-medium transition-all duration-150 cursor-pointer ${
                active
                  ? 'bg-[#F6F4EF] text-[#141413] font-semibold shadow-[2px_2px_0_0_#0F5C47]'
                  : 'text-[#C8C3B8] hover:bg-[#23221F] hover:text-[#F6F4EF]'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Icon className={`w-4 h-4 ${active ? 'text-[#0F5C47]' : 'text-[#8C877B]'}`} />
                {item.label}
              </span>
              {item.badge !== undefined && (
                <span
                  className={`font-mono text-[11px] px-1.5 py-0.5 rounded-[3px] ${
                    active ? 'bg-[#141413] text-[#F6F4EF]' : 'bg-[#262522] text-[#9A9589]'
                  }`}
                >
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="p-4 border-t border-[#2B2A27] bg-[#1A1917]">
        <div className="text-sm font-semibold text-[#F6F4EF] truncate">{user.nombre}</div>
        <div className="font-mono text-[11px] text-[#9A9589] truncate">{user.zona || user.email}</div>
        {user.plan_tipo === 'prueba' && user.days_left !== null && user.days_left !== undefined && (
          <div className="mt-2 px-2.5 py-1.5 rounded-[4px] bg-[#2B2212] border border-[#A96B0A] font-mono text-[10px] uppercase tracking-[0.06em] text-[#F5C16C]">
            {user.days_left === 0
              ? 'Prueba gratis · Último día'
              : `Prueba gratis · ${user.days_left} ${user.days_left === 1 ? 'día restante' : 'días restantes'}`}
          </div>
        )}
        <button
          type="button"
          onClick={handleLogout}
          className="mt-3 w-full py-2 px-3 rounded-[4px] bg-[#262522] hover:bg-[#C84B31] text-xs font-semibold text-[#F6F4EF] inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" /> Cerrar sesión
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F6F4EF] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 bg-[#141413] text-[#F6F4EF] sticky top-0 h-screen border-r border-[#2B2A27]">
        {SidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-[#141413]/65 animate-fade"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside
            className="relative z-10 w-72 max-w-[85vw] bg-[#141413] text-[#F6F4EF] h-full border-r border-[#2B2A27] animate-drawer-left"
            onClick={(e) => e.stopPropagation()}
          >
            {SidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Mobile Top Bar */}
        <header className="lg:hidden sticky top-0 z-30 bg-[#141413] text-[#F6F4EF] px-4 h-14 flex items-center justify-between border-b border-[#2B2A27]">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            className="p-2 -ml-2 text-[#F6F4EF]"
          >
            <Menu className="w-5 h-5" />
          </button>
          <span className="font-display text-base sm:text-lg font-semibold truncate">SG Gestión de Clientes</span>
          <button
            type="button"
            onClick={() => setActiveTab('new-sale')}
            className="px-2.5 py-1 rounded-[4px] bg-[#0F5C47] text-xs font-semibold"
          >
            + Venta
          </button>
        </header>

        <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6">
          {toast && (
            <div className="fixed bottom-5 right-5 z-50 bg-[#141413] text-[#F6F4EF] border border-[#0F5C47] px-4 py-3 rounded-[5px] shadow-[3px_3px_0_0_#0F5C47] text-sm font-medium animate-reveal">
              {toast}
            </div>
          )}

          {/* Persistent Top Commercial Radar Banner (always visible on Dashboard & Clients!) */}
          {dashboard && (activeTab === 'dashboard' || activeTab === 'clients') && (
            <CommercialRadarBanner
              radar={dashboard.radar}
              onApplyPreset={applyFilterPreset}
              onOpenClient={(id) => setSelectedClientId(id)}
            />
          )}

          {activeTab === 'dashboard' && dashboard && (
            <DashboardView
              data={dashboard}
              onApplyPreset={applyFilterPreset}
              onGoToNewSale={() => setActiveTab('new-sale')}
              onGoToCodeudores={() => setActiveTab('codeudores')}
            />
          )}

          {activeTab === 'clients' && (
            <ClientsView
              user={user}
              barrios={dashboard?.barrios || []}
              filters={filters}
              onChangeFilters={setFilters}
              onResetFilters={() => setFilters(DEFAULT_FILTERS)}
              onOpenClient={(id) => setSelectedClientId(id)}
              onGoToNewSale={() => setActiveTab('new-sale')}
              refreshTick={refreshTick}
              mesActualCorto={dashboard?.radar.mes_actual_corto || 'Este mes'}
              proximoMesCorto={dashboard?.radar.proximo_mes_corto || 'Próximo mes'}
            />
          )}

          {activeTab === 'new-sale' && (
            <NewSaleWizard
              barrios={dashboard?.barrios || []}
              existingClients={allClients}
              onComplete={(clientId) => {
                triggerRefresh();
                setActiveTab('clients');
                setSelectedClientId(clientId);
                showToast('Venta, crédito, codeudores y referencias registrados correctamente.');
              }}
              onCancel={() => setActiveTab('clients')}
            />
          )}

          {activeTab === 'codeudores' && (
            <CodeudoresView
              user={user}
              barrios={dashboard?.barrios || []}
              clients={allClients}
              onConvertedToClient={(clientId) => {
                triggerRefresh();
                setSelectedClientId(clientId);
                showToast('Codeudor convertido en cliente activo en tu cartera.');
              }}
              onDataChanged={triggerRefresh}
              refreshTick={refreshTick}
            />
          )}

          {activeTab === 'referencias' && (
            <ReferenciasView
              clients={allClients}
              onOpenClient={(id) => setSelectedClientId(id)}
              onDataChanged={triggerRefresh}
              refreshTick={refreshTick}
            />
          )}
        </main>
      </div>

      {/* Client Slide-Over Detail & Flexible Payments Drawer */}
      <ClientDetailDrawer
        clientId={selectedClientId}
        user={user}
        barrios={dashboard?.barrios || []}
        onClose={() => setSelectedClientId(null)}
        onUpdated={() => {
          triggerRefresh();
          showToast('Información actualizada.');
        }}
      />
    </div>
  );
}

export default App;
