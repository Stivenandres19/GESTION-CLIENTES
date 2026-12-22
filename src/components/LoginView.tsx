import { useState } from 'react';
import { ArrowRight, ShieldCheck, Users, Lock, Mail } from 'lucide-react';
import { apiFetch, setStoredToken } from '../lib/api';
import type { User } from '../types';

interface LoginViewProps {
  onSuccess: (user: User) => void;
}

const DEMO_ACCOUNTS = [
  {
    label: 'Administrador del Sistema',
    tag: 'ADMIN MULTITENANT',
    email: 'admin@sggestion.com',
    pass: 'admin123',
    desc: 'Crea y gestiona asesores y métricas globales.',
    accent: 'border-l-[#141413]',
  },
  {
    label: 'Camila Restrepo',
    tag: 'ASESORA · ZONA NORTE',
    email: 'camila@sggestion.com',
    pass: 'asesor123',
    desc: 'Cartera aislada: Andalucía, Laureles, Belén, San Javier.',
    accent: 'border-l-[#0F5C47]',
  },
  {
    label: 'Andrés Morales',
    tag: 'ASESOR · ZONA SUR',
    email: 'andres@sggestion.com',
    pass: 'asesor123',
    desc: 'Cartera aislada: Envigado y Sabaneta (cero mezcla).',
    accent: 'border-l-[#C84B31]',
  },
];

export function LoginView({ onSuccess }: LoginViewProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleLogin = async (targetEmail: string, targetPassword: string) => {
    setError('');
    setLoading(true);
    try {
      const data = await apiFetch<{ token: string; user: User }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email: targetEmail, password: targetPassword }),
      });
      setStoredToken(data.token);
      onSuccess(data.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo iniciar sesión.');
    } finally {
      setLoading(false);
    }
  };

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    handleLogin(email, password);
  };

  return (
    <div className="min-h-screen bg-[#F6F4EF] flex flex-col lg:flex-row">
      {/* Left Architectural Editorial Column */}
      <div className="lg:w-[54%] bg-[#141413] text-[#F6F4EF] p-8 sm:p-12 lg:p-16 flex flex-col justify-between border-b lg:border-b-0 lg:border-r border-[#2B2A27]">
        <div className="animate-reveal">
          <div className="inline-flex items-center gap-2.5 border border-[#34322D] bg-[#1E1D1B] px-3 py-1.5 rounded-[4px] mb-10">
            <span className="live-dot bg-[#10B981]" />
            <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#D8D3C8]">
              Arquitectura Multitenant · Cartera Comercial
            </span>
          </div>

          <h1 className="font-display text-4xl sm:text-5xl lg:text-[52px] font-semibold leading-[1.06] tracking-[-0.03em] text-[#F6F4EF] max-w-xl">
            SG Gestión de Clientes
            <span className="block text-[#C84B31] italic font-medium mt-1">
              Inteligencia de cartera en campo.
            </span>
          </h1>

          <p className="mt-6 text-[#B7B2A6] text-base sm:text-lg leading-relaxed max-w-lg">
            Cada asesor opera en su propio espacio privado e independiente. Filtra clientes por barrio,
            cumpleaños, mamás, papás, cobros de hoy y créditos por terminar para renovar antes que nadie.
          </p>
        </div>

        <div className="mt-12 grid grid-cols-1 sm:grid-cols-3 gap-4 animate-reveal stagger-2">
          <div className="border border-[#2C2A26] bg-[#1A1917] p-4 rounded-[5px]">
            <ShieldCheck className="w-5 h-5 text-[#22A37E] mb-3" />
            <div className="font-mono text-[11px] uppercase tracking-[0.1em] text-[#9A9589]">Aislamiento</div>
            <div className="text-sm font-semibold text-[#F6F4EF] mt-1">Espacios 100% privados</div>
          </div>
          <div className="border border-[#2C2A26] bg-[#1A1917] p-4 rounded-[5px]">
            <Users className="w-5 h-5 text-[#E59B2C] mb-3" />
            <div className="font-mono text-[11px] uppercase tracking-[0.1em] text-[#9A9589]">Prospección</div>
            <div className="text-sm font-semibold text-[#F6F4EF] mt-1">Codeudores a clientes</div>
          </div>
          <div className="border border-[#2C2A26] bg-[#1A1917] p-4 rounded-[5px]">
            <ArrowRight className="w-5 h-5 text-[#C84B31] mb-3" />
            <div className="font-mono text-[11px] uppercase tracking-[0.1em] text-[#9A9589]">Telemercadeo</div>
            <div className="text-sm font-semibold text-[#F6F4EF] mt-1">WhatsApp contextual</div>
          </div>
        </div>
      </div>

      {/* Right Crisp Form Column */}
      <div className="lg:w-[46%] p-6 sm:p-12 lg:p-16 flex items-center justify-center">
        <div className="w-full max-w-md animate-reveal stagger-1">
          <div className="micro-label mb-2">Acceso Seguro</div>
          <h2 className="font-display text-3xl font-semibold text-[#141413]">Inicia sesión</h2>
          <p className="text-sm text-[#5E5B53] mt-1.5">
            Ingresa con las credenciales creadas por el administrador del sistema.
          </p>

          <form onSubmit={onSubmit} className="mt-7 space-y-4">
            <div>
              <label className="block micro-label mb-1.5">Correo electrónico</label>
              <div className="relative">
                <Mail className="w-4 h-4 text-[#8C877B] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="asesor@empresa.com"
                  className="field-input pl-9"
                />
              </div>
            </div>

            <div>
              <label className="block micro-label mb-1.5">Contraseña</label>
              <div className="relative">
                <Lock className="w-4 h-4 text-[#8C877B] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="field-input pl-9"
                />
              </div>
            </div>

            {error && (
              <div className="p-3 bg-[#FAEBE7] border border-[#C84B31] rounded-[5px] text-sm text-[#9B2F1A] font-medium">
                {error}
              </div>
            )}

            <button type="submit" disabled={loading} className="btn-ink w-full py-2.5 mt-2 group">
              <span>{loading ? 'Verificando acceso...' : 'Entrar a mi espacio'}</span>
              <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-0.5" />
            </button>
          </form>

          {/* Fast Demo Tenant Switcher */}
          <div className="mt-9 pt-7 border-t border-[#DFDAD0]">
            <div className="flex items-center justify-between mb-3">
              <span className="micro-label">Entornos de demostración</span>
              <span className="font-mono text-[11px] text-[#8C877B]">1 clic para probar</span>
            </div>
            <div className="space-y-2.5">
              {DEMO_ACCOUNTS.map((acc) => (
                <button
                  key={acc.email}
                  type="button"
                  disabled={loading}
                  onClick={() => {
                    setEmail(acc.email);
                    setPassword(acc.pass);
                    handleLogin(acc.email, acc.pass);
                  }}
                  className={`w-full text-left surface-card-interactive border-l-4 ${acc.accent} p-3 flex items-center justify-between gap-3 group`}
                >
                  <div className="min-w-0">
                    <div className="font-mono text-[10px] uppercase tracking-[0.1em] text-[#5E5B53]">
                      {acc.tag}
                    </div>
                    <div className="text-sm font-semibold text-[#141413] truncate">{acc.label}</div>
                    <div className="text-xs text-[#5E5B53] truncate mt-0.5">{acc.desc}</div>
                  </div>
                  <ArrowRight className="w-4 h-4 text-[#8C877B] shrink-0 transition-transform duration-200 group-hover:translate-x-1 group-hover:text-[#141413]" />
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
