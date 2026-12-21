import React from 'react';
import { Link } from 'react-router-dom';
import { EarthBackground } from '../components/Background/EarthBackground';
import {
  ArrowRight,
  Rocket,
  ChevronDown,
  DollarSign,
  Users,
  PawPrint,
  Compass,
  ShieldCheck,
  CheckCircle2,
  LayoutDashboard,
  HandHeart,
  Target,
  Leaf,
  ClipboardCheck,
} from 'lucide-react';
export const LandingPage: React.FC = () => {
  const [showDemoModal, setShowDemoModal] = React.useState(false);
  const [demoSubmitted, setDemoSubmitted] = React.useState(false);
  const [demoSubmitting, setDemoSubmitting] = React.useState(false);
  const [demoError, setDemoError] = React.useState<string | null>(null);
  const [demoForm, setDemoForm] = React.useState({ name: '', email: '', org: '', phone: '' });

  // Live stats from backend (replaces hardcoded mock values)
  const [stats, setStats] = React.useState({
    speciesCount: 0,
    totalDonated: 0,
    donationsCount: 0,
    missionsCount: 0,
    orgsCount: 0,
    membersCount: 0,
  });
  const [statsLoading, setStatsLoading] = React.useState(true);

  React.useEffect(() => {
    fetch('/api/organizations/public-stats')
      .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
      .then((d) => {
        setStats({
          speciesCount: d.speciesCount ?? 0,
          totalDonated: Number(d.totalDonated) || 0,
          donationsCount: d.donationsCount ?? 0,
          missionsCount: d.missionsCount ?? 0,
          orgsCount: d.orgsCount ?? 0,
          membersCount: d.membersCount ?? 0,
        });
      })
      .catch(() => { /* keep zeros on error */ })
      .finally(() => setStatsLoading(false));
  }, []);

  const formatCLP = (n: number) => `$${n.toLocaleString('es-CL')}`;

  const handleDemoSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setDemoError(null);
    setDemoSubmitting(true);
    try {
      const res = await fetch('/api/demo-requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(demoForm),
      });
      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}));
        throw new Error(errBody.message || `Error ${res.status}`);
      }
      setDemoSubmitted(true);
      setTimeout(() => {
        setShowDemoModal(false);
        setDemoSubmitted(false);
        setDemoForm({ name: '', email: '', org: '', phone: '' });
      }, 2500);
    } catch (err) {
      setDemoError(err instanceof Error ? err.message : 'Error desconocido');
    } finally {
      setDemoSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-transparent text-[#e5e2e1] flex flex-col font-sans selection:bg-[#00a8ff]/30 selection:text-[#95ccff] relative">
      <EarthBackground />
      
      {/* Content wrapper over Three.js canvas */}
      <div className="relative z-10 flex flex-col min-h-screen">
        {/* Top Navbar */}
        <header className="sticky top-0 z-50 backdrop-blur-xl bg-[#0e0e0e]/70 border-b border-[#2a2a2a]/60 transition-all">
          <div className="max-w-7xl mx-auto px-6 h-20 flex items-center justify-between">
            {/* Brand Logo */}
            <Link to="/" className="flex items-center gap-3 group">
              <img src="/logo.png" alt="Impacta+" className="w-10 h-10 object-contain group-hover:scale-105 transition-transform" />
              <div className="flex flex-col">
                <span className="text-2xl font-black tracking-tighter uppercase italic impacta-gradient-text">
                  Impacta<span className="text-[#00d4aa]">+</span>
                </span>
                <span className="text-[10px] tracking-widest uppercase text-[#bec7d3]/70 font-semibold">
                  Digital Steward
                </span>
              </div>
            </Link>

            {/* Navigation Links */}
            <nav className="hidden md:flex items-center gap-8 text-sm font-medium text-[#bec7d3]">
              <a href="#hero" className="hover:text-[#00a8ff] transition-colors">Inicio</a>
              <a href="#modules" className="hover:text-[#00a8ff] transition-colors">Plataforma</a>
              <a href="#how-it-works" className="hover:text-[#00a8ff] transition-colors">Cómo funciona</a>
              <a href="#why-us" className="hover:text-[#00a8ff] transition-colors">Por qué Impacta+</a>
              <a href="#impact" className="hover:text-[#00a8ff] transition-colors">Impacto</a>
</nav>

            {/* Actions */}
            <div className="flex items-center gap-4">
              <Link
                to="/login"
                className="text-sm font-semibold px-5 py-2.5 rounded-lg text-[#e5e2e1] hover:text-white hover:bg-[#1c1b1b] transition-all"
              >
                Iniciar Sesión
              </Link>
              <button
                onClick={() => setShowDemoModal(true)}
                className="text-sm font-semibold px-5 py-2.5 rounded-lg bg-gradient-to-r from-[#00a8ff] to-[#00d4aa] text-[#003352] hover:opacity-90 transition-opacity shadow-md shadow-[#00a8ff]/20 flex items-center gap-2"
              >
                <span>Acceso Impacta</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </header>

        {/* Hero Section */}
        <section id="hero" className="relative overflow-hidden pt-20 pb-28 md:pt-32 md:pb-40 border-b border-[#2a2a2a]/40">
          {/* Glow ambient effects */}
          <div className="absolute top-1/4 left-1/2 -translate-x-1/2 w-[600px] h-[400px] bg-gradient-to-tr from-[#00a8ff]/15 to-[#00d4aa]/15 blur-[120px] rounded-full pointer-events-none" />

          <div className="max-w-7xl mx-auto px-6 relative z-10 text-center">
            {/* Pill Badge */}
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-[#1c1b1b]/80 border border-[#2a2a2a] mb-8 text-xs font-semibold text-[#00d4aa]">
              <span className="w-2 h-2 rounded-full bg-[#00d4aa] animate-pulse" />
              <span>SaaS Multi-tenant para Conservación & ONGs Ecológicas</span>
            </div>

            <h1 className="text-4xl md:text-6xl lg:text-7xl font-extrabold tracking-tight text-white max-w-4xl mx-auto leading-[1.1] font-headline mb-8">
              Gestión transparente y coordinada para la <span className="impacta-gradient-text">restauración del planeta</span>
            </h1>

            <p className="text-lg md:text-xl text-[#bec7d3] max-w-2xl mx-auto mb-10 leading-relaxed">
              Unifica tus socios, campañas de recaudación, inventarios de biodiversidad y misiones de campo en una sola plataforma diseñada para maximizar el impacto de tu ONG.
            </p>

            <div className="flex flex-col sm:flex-row items-center justify-center gap-4 mb-16">
              <button
                onClick={() => setShowDemoModal(true)}
                className="w-full sm:w-auto px-8 py-4 rounded-xl bg-gradient-to-r from-[#00a8ff] to-[#00d4aa] text-[#003352] font-bold text-base hover:opacity-95 transition-all shadow-xl shadow-[#00a8ff]/25 flex items-center justify-center gap-3"
              >
                <span>Demo</span>
                <Rocket className="w-5 h-5" />
              </button>
              <a
                href="#modules"
                className="w-full sm:w-auto px-8 py-4 rounded-xl bg-[#1c1b1b]/80 border border-[#2a2a2a] text-[#e5e2e1] font-semibold text-base hover:bg-[#20201f] transition-all flex items-center justify-center gap-2"
              >
                <span>Explorar Módulos</span>
                <ChevronDown className="w-5 h-5" />
              </a>
            </div>

            {/* Stats Bar — live from /api/organizations/public-stats */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 max-w-4xl mx-auto p-6 rounded-2xl glass-card border border-[#2a2a2a]">
              <div className="p-4 text-center">
                <div className="text-3xl font-extrabold text-white font-headline">
                  {statsLoading ? '…' : stats.speciesCount}
                </div>
                <div className="text-xs font-medium text-[#bec7d3] mt-1">Especies Monitoreadas</div>
              </div>
              <div className="p-4 text-center border-l border-[#2a2a2a]/60">
                <div className="text-3xl font-extrabold text-[#00a8ff] font-headline">
                  {statsLoading ? '…' : formatCLP(stats.totalDonated)}
                </div>
                <div className="text-xs font-medium text-[#bec7d3] mt-1">Recaudado en la red</div>
              </div>
              <div className="p-4 text-center border-l border-[#2a2a2a]/60">
                <div className="text-3xl font-extrabold text-[#00d4aa] font-headline">
                  {statsLoading ? '…' : stats.missionsCount}
                </div>
                <div className="text-xs font-medium text-[#bec7d3] mt-1">Misiones de Campo</div>
              </div>
              <div className="p-4 text-center border-l border-[#2a2a2a]/60">
                <div className="text-3xl font-extrabold text-[#ffb877] font-headline">
                  {statsLoading ? '…' : stats.orgsCount}
                </div>
                <div className="text-xs font-medium text-[#bec7d3] mt-1">ONGs registradas</div>
              </div>
            </div>
          </div>
        </section>

        {/* Product Modules Section */}
                {/* Cómo funciona */}
        <section id="how-it-works" className="relative overflow-hidden py-24 md:py-32 border-b border-[#2a2a2a]/40">
          <div className="max-w-7xl mx-auto px-6 relative z-10">
            <div className="text-center mb-16">
              <span className="inline-block px-3 py-1 rounded-full bg-[#00a8ff]/10 text-[#00a8ff] text-xs font-bold tracking-widest uppercase mb-4">Flujo</span>
              <h2 className="text-3xl md:text-5xl font-extrabold tracking-tight mb-4 font-headline">
                De la <span className="impacta-gradient-text">oficina a la nube</span> en 3 pasos
              </h2>
              <p className="text-[#bec7d3] text-lg max-w-2xl mx-auto">
                Configura el espacio de tu organización y empieza a ordenar campañas, donaciones y misiones desde un mismo lugar.
              </p>
            </div>

            <div className="grid md:grid-cols-3 gap-8 relative">
              {/* Connector line on md+ */}
              <div className="hidden md:block absolute top-12 left-[16%] right-[16%] h-px bg-gradient-to-r from-transparent via-[#00a8ff]/40 to-transparent" />

              <div className="relative bg-[#161616]/70 backdrop-blur border border-[#2a2a2a] rounded-2xl p-8">
                <div className="absolute -top-5 left-8 w-10 h-10 rounded-xl bg-gradient-to-br from-[#00a8ff] to-[#00d4aa] flex items-center justify-center text-[#003352] font-black text-lg shadow-lg shadow-[#00a8ff]/20">1</div>
                <h3 className="text-xl font-bold mt-2 mb-3">Crea tu organización</h3>
                <p className="text-[#bec7d3] text-sm leading-relaxed">
                  Crea el espacio de tu organización y administra el acceso del equipo según sus responsabilidades.
                </p>
              </div>

              <div className="relative bg-[#161616]/70 backdrop-blur border border-[#2a2a2a] rounded-2xl p-8">
                <div className="absolute -top-5 left-8 w-10 h-10 rounded-xl bg-gradient-to-br from-[#00a8ff] to-[#00d4aa] flex items-center justify-center text-[#003352] font-black text-lg shadow-lg shadow-[#00a8ff]/20">2</div>
                <h3 className="text-xl font-bold mt-2 mb-3">Conecta tus datos</h3>
                <p className="text-[#bec7d3] text-sm leading-relaxed">
                  Reúne el directorio de miembros, las donaciones, las campañas, las especies y las misiones de campo.
                </p>
              </div>

              <div className="relative bg-[#161616]/70 backdrop-blur border border-[#2a2a2a] rounded-2xl p-8">
                <div className="absolute -top-5 left-8 w-10 h-10 rounded-xl bg-gradient-to-br from-[#00a8ff] to-[#00d4aa] flex items-center justify-center text-[#003352] font-black text-lg shadow-lg shadow-[#00a8ff]/20">3</div>
                <h3 className="text-xl font-bold mt-2 mb-3">Coordina y reporta</h3>
                <p className="text-[#bec7d3] text-sm leading-relaxed">
                  Tu equipo puede revisar la actividad de la organización y coordinar tareas desde un mismo panel.
                </p>
              </div>
            </div>
          </div>
        </section>

<section id="modules" className="py-24 bg-[#131313]/60 backdrop-blur-md border-b border-[#2a2a2a]/40">
          <div className="max-w-7xl mx-auto px-6">
            <div className="text-center max-w-2xl mx-auto mb-16">
              <h2 className="text-xs uppercase font-bold tracking-widest text-[#00d4aa] mb-3">Módulos Integrados</h2>
              <h3 className="text-3xl md:text-4xl font-bold text-white font-headline">
                Todo lo que tu ONG necesita en un solo lugar
              </h3>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
              {/* Card 1 */}
              <div className="p-8 rounded-2xl bg-[#1c1b1b]/80 backdrop-blur-md border border-[#2a2a2a] hover:border-[#00a8ff]/50 transition-all group flex flex-col justify-between">
                <div>
                  <div className="w-12 h-12 rounded-xl bg-[#00a8ff]/10 border border-[#00a8ff]/20 flex items-center justify-center text-[#00a8ff] mb-6 group-hover:scale-110 transition-transform">
                    <DollarSign className="w-6 h-6" />
                  </div>
                  <h4 className="text-xl font-bold text-white mb-3 font-headline">Recaudación & Donaciones</h4>
                  <p className="text-sm text-[#bec7d3] leading-relaxed">
                    Consulta aportes recibidos y relaciónalos con las campañas de tu organización.
                  </p>
                </div>
                <button
                  onClick={() => setShowDemoModal(true)}
                  className="mt-8 pt-4 border-t border-[#2a2a2a]/50 text-xs font-semibold text-[#00a8ff] flex items-center gap-1 hover:underline text-left"
                >
                  <span>Solicitar demostración</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>

              {/* Card 2 */}
              <div className="p-8 rounded-2xl bg-[#1c1b1b]/80 backdrop-blur-md border border-[#2a2a2a] hover:border-[#00d4aa]/50 transition-all group flex flex-col justify-between">
                <div>
                  <div className="w-12 h-12 rounded-xl bg-[#00d4aa]/10 border border-[#00d4aa]/20 flex items-center justify-center text-[#00d4aa] mb-6 group-hover:scale-110 transition-transform">
                    <Users className="w-6 h-6" />
                  </div>
                  <h4 className="text-xl font-bold text-white mb-3 font-headline">Gestión de Socios</h4>
                  <p className="text-sm text-[#bec7d3] leading-relaxed">
                    Directorio de socios y voluntarios con validación de RUT y datos de contacto.
                  </p>
                </div>
                <button
                  onClick={() => setShowDemoModal(true)}
                  className="mt-8 pt-4 border-t border-[#2a2a2a]/50 text-xs font-semibold text-[#00d4aa] flex items-center gap-1 hover:underline text-left"
                >
                  <span>Solicitar demostración</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>

              {/* Card 3 */}
              <div className="p-8 rounded-2xl bg-[#1c1b1b]/80 backdrop-blur-md border border-[#2a2a2a] hover:border-[#ffb877]/50 transition-all group flex flex-col justify-between">
                <div>
                  <div className="w-12 h-12 rounded-xl bg-[#ffb877]/10 border border-[#ffb877]/20 flex items-center justify-center text-[#ffb877] mb-6 group-hover:scale-110 transition-transform">
                    <PawPrint className="w-6 h-6" />
                  </div>
                  <h4 className="text-xl font-bold text-white mb-3 font-headline">Biblioteca de Especies</h4>
                  <p className="text-sm text-[#bec7d3] leading-relaxed">
                    Fichas de flora y fauna con descripciones e imágenes. No incluyen una clasificación UICN validada.
                  </p>
                </div>
                <button
                  onClick={() => setShowDemoModal(true)}
                  className="mt-8 pt-4 border-t border-[#2a2a2a]/50 text-xs font-semibold text-[#ffb877] flex items-center gap-1 hover:underline text-left"
                >
                  <span>Solicitar demostración</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>

              {/* Card 4 */}
              <div className="p-8 rounded-2xl bg-[#1c1b1b]/80 backdrop-blur-md border border-[#2a2a2a] hover:border-[#00a8ff]/50 transition-all group flex flex-col justify-between">
                <div>
                  <div className="w-12 h-12 rounded-xl bg-[#00a8ff]/10 border border-[#00a8ff]/20 flex items-center justify-center text-[#00a8ff] mb-6 group-hover:scale-110 transition-transform">
                    <Compass className="w-6 h-6" />
                  </div>
                  <h4 className="text-xl font-bold text-white mb-3 font-headline">Misiones de Campo</h4>
                  <p className="text-sm text-[#bec7d3] leading-relaxed">
                    Planifica actividades y actualiza tareas. El registro local de tareas puede sincronizar cambios al recuperar conexión.
                  </p>
                </div>
                <button
                  onClick={() => setShowDemoModal(true)}
                  className="mt-8 pt-4 border-t border-[#2a2a2a]/50 text-xs font-semibold text-[#00a8ff] flex items-center gap-1 hover:underline text-left"
                >
                  <span>Solicitar demostración</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* Live Impact Feature Highlight */}
                {/* Por qué Impacta+ */}
        <section id="why-us" className="relative overflow-hidden py-24 md:py-32 border-b border-[#2a2a2a]/40">
          <div className="max-w-7xl mx-auto px-6 relative z-10">
            <div className="text-center mb-16">
              <span className="inline-block px-3 py-1 rounded-full bg-[#00d4aa]/10 text-[#00d4aa] text-xs font-bold tracking-widest uppercase mb-4">Diferencia</span>
              <h2 className="text-3xl md:text-5xl font-extrabold tracking-tight mb-4 font-headline">
                Construido <span className="impacta-gradient-text">para la conservación</span>, no adaptada después
              </h2>
              <p className="text-[#bec7d3] text-lg max-w-2xl mx-auto">
                Otros SaaS genéricos funcionan para retailers y fintech. Para ONGs hay problemas específicos: transparencia de fondos, coordinación en terreno, padrón de voluntarios, reporting a donantes. Eso es lo que resolvemos.
              </p>
            </div>

            <div className="grid md:grid-cols-2 gap-6">
              <div className="bg-[#161616]/70 border border-[#2a2a2a] rounded-2xl p-8 hover:border-[#00a8ff]/40 transition-colors">
                <div className="w-12 h-12 rounded-xl bg-[#00a8ff]/10 flex items-center justify-center mb-4">
                  <ShieldCheck className="w-6 h-6 text-[#00a8ff]" />
                </div>
                <h3 className="text-xl font-bold mb-2">Multi-tenant estricto</h3>
                <p className="text-[#bec7d3] text-sm leading-relaxed">
                  El acceso se limita a la organización asociada a la sesión y al rol de cada usuario.
                </p>
              </div>

              <div className="bg-[#161616]/70 border border-[#2a2a2a] rounded-2xl p-8 hover:border-[#00a8ff]/40 transition-colors">
                <div className="w-12 h-12 rounded-xl bg-[#00d4aa]/10 flex items-center justify-center mb-4">
                  <Compass className="w-6 h-6 text-[#00d4aa]" />
                </div>
                <h3 className="text-xl font-bold mb-2">Diseñado para terreno</h3>
                <p className="text-[#bec7d3] text-sm leading-relaxed">
                  Misiones con listas de tareas que se pueden actualizar sin conexión y sincronizar cuando vuelve internet.
                </p>
              </div>

              <div className="bg-[#161616]/70 border border-[#2a2a2a] rounded-2xl p-8 hover:border-[#00a8ff]/40 transition-colors">
                <div className="w-12 h-12 rounded-xl bg-[#00a8ff]/10 flex items-center justify-center mb-4">
                  <DollarSign className="w-6 h-6 text-[#00a8ff]" />
                </div>
                <h3 className="text-xl font-bold mb-2">Donaciones con trazabilidad</h3>
                <p className="text-[#bec7d3] text-sm leading-relaxed">
                  Los aportes quedan asociados a la organización y, cuando corresponde, a una campaña y un miembro.
                </p>
              </div>

              <div className="bg-[#161616]/70 border border-[#2a2a2a] rounded-2xl p-8 hover:border-[#00a8ff]/40 transition-colors">
                <div className="w-12 h-12 rounded-xl bg-[#00d4aa]/10 flex items-center justify-center mb-4">
                  <Users className="w-6 h-6 text-[#00d4aa]" />
                </div>
                <h3 className="text-xl font-bold mb-2">Padrón de miembros y voluntarios</h3>
                <p className="text-[#bec7d3] text-sm leading-relaxed">
                  Mantén un directorio de socios y voluntarios con su información de contacto y estado.
                </p>
              </div>
            </div>
          </div>
        </section>

<section id="impact" className="py-24 bg-transparent border-b border-[#2a2a2a]/40">
          <div className="max-w-7xl mx-auto px-6 grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
            <div>
              <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-[#00d4aa]/10 text-[#00d4aa] text-xs font-bold mb-4 border border-[#00d4aa]/20">
                <ShieldCheck className="w-4 h-4" />
                <span>Aislamiento por Organización (Multi-Tenant)</span>
              </div>
              <h3 className="text-3xl md:text-5xl font-extrabold text-white font-headline mb-6 leading-tight">
                Datos de tu organización con acceso controlado
              </h3>
              <p className="text-[#bec7d3] text-base leading-relaxed mb-6">
                Cada solicitud opera dentro de la organización asociada a la sesión del usuario y sus permisos.
              </p>
              <ul className="space-y-4">
                <li className="flex items-start gap-3">
                  <CheckCircle2 className="w-5 h-5 text-[#00d4aa] shrink-0 mt-0.5" />
                  <span className="text-sm text-[#e5e2e1]">Datos asociados a la organización del usuario</span>
                </li>
                <li className="flex items-start gap-3">
                  <CheckCircle2 className="w-5 h-5 text-[#00d4aa] shrink-0 mt-0.5" />
                  <span className="text-sm text-[#e5e2e1]">Roles diferenciados (SuperAdmin, Admin, Operator, Viewer)</span>
                </li>
                <li className="flex items-start gap-3">
                  <CheckCircle2 className="w-5 h-5 text-[#00d4aa] shrink-0 mt-0.5" />
                  <span className="text-sm text-[#e5e2e1]">Consulta de donaciones registradas en la organización</span>
                </li>
              </ul>
            </div>

            <section className="overflow-hidden rounded-3xl glass-card" aria-label="Vista de la plataforma y datos agregados">
              <div className="flex items-center justify-between gap-4 border-b border-[#2a2a2a]/70 bg-[#131313]/90 px-5 py-4 sm:px-6">
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#00a8ff] to-[#00d4aa] text-[#003352]"><LayoutDashboard className="h-4 w-4" /></span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-white">Panel de Control</p>
                    <p className="text-xs text-[#bec7d3]">Vista general de Impacta+</p>
                  </div>
                </div>
                <span className="shrink-0 rounded-full bg-[#00d4aa]/10 px-3 py-1 text-xs font-medium text-[#00d4aa]">Datos agregados</span>
              </div>

              <div className="grid sm:grid-cols-[150px_1fr]">
                <div aria-hidden="true" className="hidden space-y-1 border-r border-[#2a2a2a]/60 bg-[#111111]/70 p-4 sm:block">
                  <p className="mb-3 px-3 text-[10px] font-semibold uppercase tracking-widest text-[#7f8994]">Organización</p>
                  <span className="flex items-center gap-2 rounded-lg bg-[#00a8ff]/10 px-3 py-2 text-xs font-medium text-[#95ccff]"><LayoutDashboard className="h-3.5 w-3.5" />Resumen</span>
                  <span className="flex items-center gap-2 rounded-lg px-3 py-2 text-xs text-[#bec7d3]"><Users className="h-3.5 w-3.5" />Miembros</span>
                  <span className="flex items-center gap-2 rounded-lg px-3 py-2 text-xs text-[#bec7d3]"><HandHeart className="h-3.5 w-3.5" />Donaciones</span>
                  <span className="flex items-center gap-2 rounded-lg px-3 py-2 text-xs text-[#bec7d3]"><Target className="h-3.5 w-3.5" />Campañas</span>
                  <span className="flex items-center gap-2 rounded-lg px-3 py-2 text-xs text-[#bec7d3]"><Leaf className="h-3.5 w-3.5" />Especies</span>
                  <span className="flex items-center gap-2 rounded-lg px-3 py-2 text-xs text-[#bec7d3]"><ClipboardCheck className="h-3.5 w-3.5" />Misiones</span>
                </div>

                <div className="min-w-0 p-5 sm:p-6">
                  <div className="mb-5">
                    <p className="text-xs font-medium text-[#00d4aa]">Impacta+ en la red</p>
                    <h4 className="mt-1 font-headline text-xl font-semibold text-white sm:text-2xl">Conservación coordinada</h4>
                    <p className="mt-2 text-xs leading-relaxed text-[#bec7d3]">Indicadores agregados de las organizaciones registradas en la plataforma.</p>
                  </div>
                  <dl className="grid grid-cols-2 gap-3">
                    <div className="rounded-xl bg-[#1c1b1b]/90 p-4">
                      <dt className="text-xs text-[#bec7d3]">Organizaciones</dt>
                      <dd className="mt-2 font-headline text-2xl font-semibold text-[#00a8ff]">{statsLoading ? '…' : stats.orgsCount}</dd>
                    </div>
                    <div className="rounded-xl bg-[#1c1b1b]/90 p-4">
                      <dt className="text-xs text-[#bec7d3]">Miembros</dt>
                      <dd className="mt-2 font-headline text-2xl font-semibold text-[#00d4aa]">{statsLoading ? '…' : stats.membersCount}</dd>
                    </div>
                    <div className="rounded-xl bg-[#1c1b1b]/90 p-4">
                      <dt className="text-xs text-[#bec7d3]">Misiones</dt>
                      <dd className="mt-2 font-headline text-2xl font-semibold text-[#ffb877]">{statsLoading ? '…' : stats.missionsCount}</dd>
                    </div>
                    <div className="rounded-xl bg-[#1c1b1b]/90 p-4">
                      <dt className="text-xs text-[#bec7d3]">Especies</dt>
                      <dd className="mt-2 font-headline text-2xl font-semibold text-white">{statsLoading ? '…' : stats.speciesCount}</dd>
                    </div>
                  </dl>
                  <div className="mt-3 flex items-center justify-between gap-3 rounded-xl bg-[#1c1b1b]/70 px-4 py-3">
                    <span className="flex items-center gap-2 text-xs text-[#bec7d3]"><DollarSign className="h-4 w-4 text-[#00a8ff]" />Donaciones registradas</span>
                    <span className="text-sm font-semibold text-white">{statsLoading ? '…' : stats.donationsCount}</span>
                  </div>
                </div>
              </div>
            </section>
          </div>
        </section>



        {/* CTA Bottom Banner */}
        <section className="py-20 bg-transparent relative overflow-hidden">
          <div className="max-w-4xl mx-auto px-6 text-center relative z-10">
            <h2 className="text-3xl md:text-5xl font-extrabold text-white font-headline mb-6">
              ¿Listo para llevar el impacto de tu ONG al siguiente nivel?
            </h2>
            <p className="text-base md:text-lg text-[#bec7d3] mb-8 max-w-xl mx-auto">
              Únete a la red de organizaciones que ya están transformando la conservación ecológica con transparencia y tecnología.
            </p>
            <button
              onClick={() => setShowDemoModal(true)}
              className="inline-flex items-center gap-3 px-8 py-4 rounded-xl bg-gradient-to-r from-[#00a8ff] to-[#00d4aa] text-[#003352] font-bold text-base hover:opacity-90 transition-opacity shadow-lg shadow-[#00a8ff]/20"
            >
              <span>Solicitar Demostración Gratis</span>
              <ArrowRight className="w-5 h-5" />
            </button>
          </div>
        </section>

        {/* Footer */}
        <footer className="mt-auto border-t border-[#2a2a2a]/60 bg-[#0e0e0e]/90 backdrop-blur-md py-12 text-xs text-[#bec7d3]">
          <div className="max-w-7xl mx-auto px-6 flex flex-col md:flex-row items-center justify-between gap-6">
            <div className="flex items-center gap-3">
              <img src="/logo.png" alt="Impacta+" className="w-6 h-6 object-contain" />
              <span className="font-bold text-white font-headline">Impacta+</span>
              <span>— Plataforma SaaS para ONGs y Conservación</span>
            </div>
            <div className="flex flex-col sm:flex-row items-center gap-2 sm:gap-4 text-center sm:text-right">
              <span>© {new Date().getFullYear()} Impacta+. Todos los derechos reservados.</span>
              <span className="hidden sm:inline text-[#2a2a2a]">|</span>
              <span className="inline-flex items-center gap-1.5 text-[#95ccff]/90 font-medium">
                Operado por{' '}
                <a
                  href="https://pinguinoseguro.cl"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-white hover:text-[#00d4aa] transition-colors font-semibold"
                >
                  Pingüino Seguro
                </a>
              </span>
            </div>
          </div>
        </footer>
      </div>

      {/* Demo Request Modal */}
      {showDemoModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="relative w-full max-w-md p-8 rounded-3xl bg-[#1c1b1b] border border-[#2a2a2a] shadow-2xl">
            <button
              onClick={() => setShowDemoModal(false)}
              className="absolute top-6 right-6 text-[#bec7d3] hover:text-white text-xl font-bold"
            >
              ✕
            </button>

            {demoSubmitted ? (
              <div className="text-center py-8">
                <div className="w-16 h-16 rounded-full bg-[#00d4aa]/20 text-[#00d4aa] flex items-center justify-center mx-auto mb-4 text-3xl font-bold">
                  ✓
                </div>
                <h3 className="text-2xl font-bold text-white mb-2">¡Solicitud Enviada!</h3>
                <p className="text-sm text-[#bec7d3]">
                  Un especialista de Impacta+ se pondrá en contacto contigo a la brevedad.
                </p>
              </div>
            ) : (
              <div>
                <div className="flex items-center gap-3 mb-6">
                  <img src="/logo.png" alt="Impacta+" className="w-8 h-8 object-contain" />
                  <h3 className="text-2xl font-bold text-white font-headline">Solicitar Demo</h3>
                </div>
                <p className="text-xs text-[#bec7d3] mb-6">
                  Completa tus datos para agendar una demostración personalizada del sistema para tu ONG.
                </p>

                <form onSubmit={handleDemoSubmit} className="space-y-4">
                  <div>
                    <label className="block text-xs font-bold text-[#bec7d3] mb-1">Nombre Completo</label>
                    <input
                      type="text"
                      required
                      value={demoForm.name}
                      onChange={(e) => setDemoForm({ ...demoForm, name: e.target.value })}
                      placeholder="Juan Pérez"
                      className="w-full px-4 py-3 rounded-xl bg-[#0e0e0e] border border-[#2a2a2a] text-white text-sm focus:outline-none focus:border-[#00a8ff]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-[#bec7d3] mb-1">Nombre de la ONG</label>
                    <input
                      type="text"
                      required
                      value={demoForm.org}
                      onChange={(e) => setDemoForm({ ...demoForm, org: e.target.value })}
                      placeholder="Fundación Bosques Nativos"
                      className="w-full px-4 py-3 rounded-xl bg-[#0e0e0e] border border-[#2a2a2a] text-white text-sm focus:outline-none focus:border-[#00a8ff]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-[#bec7d3] mb-1">Correo Electrónico</label>
                    <input
                      type="email"
                      required
                      value={demoForm.email}
                      onChange={(e) => setDemoForm({ ...demoForm, email: e.target.value })}
                      placeholder="contacto@tuong.org"
                      className="w-full px-4 py-3 rounded-xl bg-[#0e0e0e] border border-[#2a2a2a] text-white text-sm focus:outline-none focus:border-[#00a8ff]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-[#bec7d3] mb-1">Teléfono (Opcional)</label>
                    <input
                      type="tel"
                      value={demoForm.phone}
                      onChange={(e) => setDemoForm({ ...demoForm, phone: e.target.value })}
                      placeholder="+56 9 1234 5678"
                      className="w-full px-4 py-3 rounded-xl bg-[#0e0e0e] border border-[#2a2a2a] text-white text-sm focus:outline-none focus:border-[#00a8ff]"
                    />
                  </div>

                  {demoError && (
                    <div className="text-xs text-red-400 bg-red-500/10 border border-red-500/30 rounded-lg p-3">
                      {demoError}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={demoSubmitting}
                    className="w-full py-4 mt-2 rounded-xl bg-gradient-to-r from-[#00a8ff] to-[#00d4aa] text-[#003352] font-bold text-sm hover:opacity-90 transition-opacity disabled:opacity-60 disabled:cursor-not-allowed"
                  >
                    {demoSubmitting ? 'Enviando…' : 'Enviar Solicitud'}
                  </button>
                </form>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
