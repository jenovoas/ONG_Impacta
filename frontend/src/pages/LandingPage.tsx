import React from 'react';
import { Link } from 'react-router-dom';
import { EarthBackground } from '../components/Background/EarthBackground';
import {
  ArrowRight,
  ChevronDown,
  DollarSign,
  Users,
  PawPrint,
  Compass,
  ShieldCheck,
  CheckCircle2,
  Heart,
} from 'lucide-react';

type PublicStats = {
  speciesCount: number;
  totalDonated: number;
  donationsCount: number;
  missionsCount: number;
  orgsCount: number;
  membersCount: number;
};

export const LandingPage: React.FC = () => {
  const [showDemoModal, setShowDemoModal] = React.useState(false);
  const [helpChoice, setHelpChoice] = React.useState<'campaign' | 'share' | 'learn'>('campaign');
  const [demoSubmitted, setDemoSubmitted] = React.useState(false);
  const [demoSubmitting, setDemoSubmitting] = React.useState(false);
  const [demoError, setDemoError] = React.useState<string | null>(null);
  const [demoForm, setDemoForm] = React.useState({ name: '', email: '', org: '', phone: '' });

  const [stats, setStats] = React.useState<PublicStats | null>(null);
  const [statsLoading, setStatsLoading] = React.useState(true);
  const [statsError, setStatsError] = React.useState(false);

  React.useEffect(() => {
    fetch('/api/organizations/public-stats')
      .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
      .then((d: PublicStats) => {
        setStats({
          speciesCount: d.speciesCount ?? 0,
          totalDonated: Number(d.totalDonated) || 0,
          donationsCount: d.donationsCount ?? 0,
          missionsCount: d.missionsCount ?? 0,
          orgsCount: d.orgsCount ?? 0,
          membersCount: d.membersCount ?? 0,
        });
      })
      .catch(() => setStatsError(true))
      .finally(() => setStatsLoading(false));
  }, []);

  const hasPublishedActivity = stats !== null && Object.values(stats).some((value) => value > 0);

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
    <div className="relative min-h-screen overflow-x-clip bg-transparent text-[#e5e2e1] font-sans selection:bg-[#00a8ff]/30 selection:text-[#95ccff]">
      <EarthBackground />
      <div className="relative z-10 flex min-h-screen flex-col">
        {/* Top Navbar */}
        <header className="sticky top-0 z-50 border-b border-white/15 bg-[#07131b]/85 backdrop-blur-md">
          <div className="mx-auto flex min-h-16 max-w-7xl items-center justify-between gap-2 px-4 py-2 sm:px-6 md:h-20 md:gap-6 md:py-0">
            {/* Brand Logo */}
            <Link to="/" className="flex min-h-11 shrink-0 items-center gap-2 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#80d8ff] sm:gap-3">
              {/* TODO: reemplazar por el logo definitivo aprobado. */}
              <img src="/logo.png" alt="" className="hidden h-10 w-10 shrink-0 object-contain sm:block" />
              <div className="flex flex-col">
                <span className="text-xl font-black tracking-tight text-white sm:text-2xl">
                  Impacta<span className="text-[#00d4aa]">+</span>
                </span>
                <span className="hidden text-[10px] font-semibold uppercase tracking-widest text-[#bec7d3] sm:block">
                  Conservación y comunidad
                </span>
              </div>
            </Link>

            {/* Navigation Links */}
            <nav aria-label="Navegación principal" className="hidden items-center gap-5 text-sm font-medium text-[#d1d8e0] lg:flex">
              <a href="#hero" className="flex min-h-11 min-w-11 items-center justify-center px-1 hover:text-[#80d8ff]">Inicio</a>
              <a href="#impact" className="flex min-h-11 min-w-11 items-center justify-center px-1 hover:text-[#80d8ff]">Qué hacemos</a>
              <a href="#how-it-works" className="flex min-h-11 min-w-11 items-center justify-center px-1 hover:text-[#80d8ff]">Cómo funciona</a>
              <a href="#why-us" className="flex min-h-11 min-w-11 items-center justify-center px-1 hover:text-[#80d8ff]">Por qué Impacta+</a>
              <a href="#impact" className="flex min-h-11 min-w-11 items-center justify-center px-1 hover:text-[#80d8ff]">Impacto</a>
            </nav>

            {/* Actions */}
            <div className="flex shrink-0 items-center gap-1 sm:gap-2">
              <Link
                to="/login"
                className="flex min-h-11 items-center whitespace-nowrap rounded-lg px-2 text-xs font-semibold text-[#e5e2e1] hover:bg-[#1c1b1b] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#80d8ff] sm:px-3 sm:text-sm"
              >
                Ingresar
              </Link>
              <Link to="/login" className="flex min-h-11 items-center whitespace-nowrap rounded-lg bg-[#80d8ff] px-2.5 text-xs font-bold text-[#001d32] hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#80d8ff] sm:px-3 sm:text-sm">
                Crear mi página P2P
              </Link>
            </div>
          </div>
        </header>

        <main id="main-content">
        <section id="hero" className="relative isolate py-16 sm:py-20 md:py-28">
          <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 z-0 h-full bg-gradient-to-b from-[#07131b]/75 via-[#07131b]/55 to-transparent" />
          <div className="relative z-10 mx-auto max-w-7xl px-4 text-center sm:px-6">
            {/* Pill Badge */}
            <div className="mb-7 inline-flex items-center gap-2 rounded-full border border-[#49606a] bg-[#182126] px-4 py-2 text-xs font-semibold text-[#b9f4e4]">
              <span className="h-2 w-2 rounded-full bg-[#00d4aa]" />
              <span>Organizaciones y comunidades cuidando su territorio</span>
            </div>

            <div className="text-readability-glow hero-copy-glow mx-auto mb-9 max-w-4xl">
            <h1 className="hero-enter hero-enter-2 mx-auto mb-7 max-w-4xl font-headline text-4xl font-extrabold leading-[1.08] tracking-tight text-white sm:text-5xl md:text-6xl">
              Cada aporte suma vida real al territorio
            </h1>

            <p className="hero-enter hero-enter-3 mx-auto max-w-2xl text-base leading-relaxed text-[#d3dbe3] sm:text-lg">
              Conecta con iniciativas de conservación, conoce el trabajo de las organizaciones y encuentra una forma concreta de participar.
            </p>
            </div>

            <div className="hero-enter hero-enter-4 mb-2 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <a href="#impact" className="flex min-h-12 w-full items-center justify-center rounded-lg bg-[#80d8ff] px-7 text-base font-bold text-[#001d32] shadow-[0_12px_35px_rgba(0,168,255,0.25)] transition duration-200 hover:-translate-y-0.5 hover:bg-white active:translate-y-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#80d8ff] sm:w-auto">
                Ver campañas activas
              </a>
              <a
                href="#how-it-works"
                className="flex min-h-12 w-full items-center justify-center gap-2 rounded-lg border border-[#70818a] px-7 text-base font-semibold text-white hover:bg-[#1c272c] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#80d8ff] sm:w-auto"
              >
                <span>Conocer el impacto</span>
                <ChevronDown className="w-5 h-5" />
              </a>
            </div>

          </div>
        </section>

        {/* Product Modules Section */}
                {/* Cómo funciona */}
        <section id="how-it-works" className="relative isolate overflow-hidden py-24 md:py-32">
          <div className="max-w-7xl mx-auto px-6 relative z-10">
            <div className="text-readability-glow how-heading-glow mx-auto mb-10 max-w-3xl text-center">
              <span className="mb-4 inline-flex rounded-full border border-[#00d4aa]/30 bg-[#00d4aa]/10 px-3 py-1 text-xs font-bold text-[#b9f4e4]">Participar a tu manera</span>
              <h2 className="mb-4 text-3xl font-extrabold tracking-tight text-white md:text-5xl">¿Cómo puedes ayudar?</h2>
              <p className="mx-auto max-w-2xl text-lg text-[#d3dbe3]">Cada persona puede acercarse al cuidado del territorio de una forma distinta.</p>
            </div>
            <div className="grid gap-4 md:grid-cols-3" role="group" aria-label="Formas de participar">
              {([
                { id: 'campaign', title: 'Apoyar una campaña', text: 'Conoce iniciativas y elige la que quieras acompañar.', icon: Heart },
                { id: 'share', title: 'Invitar a más personas', text: 'Comparte una causa con tu comunidad y amistades.', icon: Users },
                { id: 'learn', title: 'Conocer el trabajo', text: 'Explora la actividad pública de las organizaciones.', icon: Compass },
              ] as const).map((choice) => {
                const Icon = choice.icon;
                const active = helpChoice === choice.id;
                return <button key={choice.id} type="button" aria-pressed={active} onClick={() => setHelpChoice(choice.id)} className={`help-card rounded-2xl border p-6 text-left transition-all duration-300 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#80d8ff] ${active ? 'border-[#80d8ff]/70 bg-[#0a2938]/90 shadow-[0_16px_50px_rgba(0,168,255,0.16)]' : 'border-white/15 bg-[#07131b]/65 hover:border-[#80d8ff]/40 hover:bg-[#0a1d28]/80'}`}>
                  <span className={`flex h-11 w-11 items-center justify-center rounded-xl ${active ? 'bg-[#80d8ff]/15 text-[#80d8ff]' : 'bg-white/5 text-[#b9f4e4]'}`}><Icon aria-hidden="true" className="h-5 w-5" /></span>
                  <span className="mt-4 block text-lg font-semibold text-white">{choice.title}</span>
                  <span className="mt-2 block text-sm leading-relaxed text-[#d3dbe3]">{choice.text}</span>
                </button>;
              })}
            </div>
            <div aria-live="polite" className="mt-5 rounded-xl border border-white/10 bg-[#07131b]/75 px-5 py-4 text-sm text-[#d3dbe3] shadow-[0_12px_40px_rgba(0,20,30,0.25)]">
              {helpChoice === 'campaign' && <>Empieza por <a href="#impact" className="font-semibold text-[#80d8ff] underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-[#80d8ff]">ver la actividad pública</a> de Impacta+.</>}
              {helpChoice === 'share' && <>Cuando encuentres una iniciativa que te importe, comparte su información con las personas cercanas.</>}
              {helpChoice === 'learn' && <>En esta página puedes revisar la actividad pública disponible y conocer las herramientas de las organizaciones.</>}
            </div>
          </div>
        </section>

<section id="modules" className="border-b border-[#2a2a2a] bg-[#131313] py-20">
          <div className="max-w-7xl mx-auto px-6">
            <div className="text-center max-w-2xl mx-auto mb-16">
              <h2 className="text-xs uppercase font-bold tracking-widest text-[#00d4aa] mb-3">Módulos Integrados</h2>
              <h3 className="text-3xl md:text-4xl font-bold text-white font-headline">
                Herramientas para organizar el trabajo de tu ONG
              </h3>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
              {/* Card 1 */}
              <div className="p-8 rounded-2xl bg-[#1c1b1b]/80 backdrop-blur-md border border-[#2a2a2a] hover:border-[#00a8ff]/50 transition-all group flex flex-col justify-between">
                <div>
                  <div className="w-12 h-12 rounded-xl bg-[#00a8ff]/10 border border-[#00a8ff]/20 flex items-center justify-center text-[#00a8ff] mb-6 group-hover:scale-110 transition-transform">
                    <DollarSign className="w-6 h-6" />
                  </div>
                  <h4 className="text-xl font-bold text-white mb-3 font-headline">Donaciones y pagos en línea</h4>
                  <p className="text-sm text-[#bec7d3] leading-relaxed">
                    La gestión de donaciones y los pagos en línea están pendientes por implementar y forman parte de la hoja de ruta.
                  </p>
                </div>
                <button
                  onClick={() => setShowDemoModal(true)}
                  className="mt-8 flex min-h-11 items-center gap-2 border-t border-[#45545a] pt-3 text-sm font-semibold text-[#80d8ff] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#80d8ff]"
                >
                  <span>Solicitar demo</span>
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
                    Directorio interno para organizar socios y miembros del equipo. La inscripción pública de voluntariado está pendiente por implementar y forma parte de la hoja de ruta.
                  </p>
                </div>
                <button
                  onClick={() => setShowDemoModal(true)}
                  className="mt-8 flex min-h-11 items-center gap-2 border-t border-[#45545a] pt-3 text-sm font-semibold text-[#b9f4e4] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#80d8ff]"
                >
                  <span>Solicitar demo</span>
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
                  className="mt-8 flex min-h-11 items-center gap-2 border-t border-[#45545a] pt-3 text-sm font-semibold text-[#80d8ff] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#80d8ff]"
                >
                  <span>Solicitar demo</span>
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
                    Organiza actividades y tareas de trabajo en terreno desde el espacio de tu organización.
                  </p>
                </div>
                <button
                  onClick={() => setShowDemoModal(true)}
                  className="mt-8 flex min-h-11 items-center gap-2 border-t border-[#45545a] pt-3 text-sm font-semibold text-[#80d8ff] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#80d8ff]"
                >
                  <span>Solicitar demo</span>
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
                Herramientas para coordinar el trabajo de conservación
              </h2>
              <p className="max-w-2xl mx-auto text-lg text-[#d3dbe3]">
                Impacta+ reúne herramientas para ordenar la operación de organizaciones sociales y ambientales.
              </p>
            </div>

            <div className="grid md:grid-cols-2 gap-6">
              <div className="bg-[#161616]/70 border border-[#2a2a2a] rounded-2xl p-8 hover:border-[#00a8ff]/40 transition-colors">
                <div className="w-12 h-12 rounded-xl bg-[#00a8ff]/10 flex items-center justify-center mb-4">
                  <ShieldCheck className="w-6 h-6 text-[#00a8ff]" />
                </div>
                <h3 className="text-xl font-bold mb-2">Multi-tenant estricto</h3>
                <p className="text-sm leading-relaxed text-[#d3dbe3]">
                  El acceso se limita a la organización asociada a la sesión y al rol de cada usuario.
                </p>
              </div>

              <div className="bg-[#161616]/70 border border-[#2a2a2a] rounded-2xl p-8 hover:border-[#00a8ff]/40 transition-colors">
                <div className="w-12 h-12 rounded-xl bg-[#00d4aa]/10 flex items-center justify-center mb-4">
                  <Compass className="w-6 h-6 text-[#00d4aa]" />
                </div>
                <h3 className="text-xl font-bold mb-2">Diseñado para terreno</h3>
                <p className="text-sm leading-relaxed text-[#d3dbe3]">
                  Herramientas para organizar actividades y tareas de terreno desde un mismo espacio.
                </p>
              </div>

              <div className="bg-[#161616]/70 border border-[#2a2a2a] rounded-2xl p-8 hover:border-[#00a8ff]/40 transition-colors">
                <div className="w-12 h-12 rounded-xl bg-[#00a8ff]/10 flex items-center justify-center mb-4">
                  <DollarSign className="w-6 h-6 text-[#00a8ff]" />
                </div>
                <h3 className="text-xl font-bold mb-2">Donaciones y pagos en línea</h3>
                <p className="text-sm leading-relaxed text-[#d3dbe3]">
                  Este módulo está pendiente por implementar y forma parte de la hoja de ruta.
                </p>
              </div>

              <div className="bg-[#161616]/70 border border-[#2a2a2a] rounded-2xl p-8 hover:border-[#00a8ff]/40 transition-colors">
                <div className="w-12 h-12 rounded-xl bg-[#00d4aa]/10 flex items-center justify-center mb-4">
                  <Users className="w-6 h-6 text-[#00d4aa]" />
                </div>
                <h3 className="text-xl font-bold mb-2">Padrón de miembros y voluntarios</h3>
                <p className="text-sm leading-relaxed text-[#d3dbe3]">
                  Organiza el directorio interno de miembros. La inscripción pública de voluntariado está pendiente por implementar y forma parte de la hoja de ruta.
                </p>
              </div>
            </div>
          </div>
        </section>

<section id="impact" className="border-b border-white/15 bg-[#07131b]/85 backdrop-blur-md py-20">
          <div className="max-w-7xl mx-auto px-6 grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
            <div>
              <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-[#00d4aa]/10 text-[#00d4aa] text-xs font-bold mb-4 border border-[#00d4aa]/20">
                <ShieldCheck className="w-4 h-4" />
                <span>Aislamiento por Organización (Multi-Tenant)</span>
              </div>
              <h3 className="text-3xl md:text-5xl font-extrabold text-white font-headline mb-6 leading-tight">
                Datos de tu organización con acceso controlado
              </h3>
              <p className="mb-6 text-base leading-relaxed text-[#d3dbe3]">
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

            <section className="rounded-2xl border border-[#45545a] bg-[#151b1e] p-6 sm:p-8" aria-labelledby="public-activity-heading">
              <h3 id="public-activity-heading" className="font-headline text-2xl font-semibold text-white">Actividad pública</h3>
              {statsLoading ? (
                <p className="mt-5 text-sm text-[#d3dbe3]" role="status">Cargando métricas públicas…</p>
              ) : statsError || !stats ? (
                <p className="mt-5 text-sm leading-relaxed text-[#d3dbe3]" role="status">
                  Las métricas públicas no están disponibles por el momento.
                </p>
              ) : !hasPublishedActivity ? (
                <div className="mt-5 border-l-2 border-[#00d4aa] pl-4">
                  <h4 className="font-semibold text-white">Sin actividad publicada todavía</h4>
                  <p className="mt-2 text-sm leading-relaxed text-[#d3dbe3]">
                    Aún no hay métricas públicas que mostrar. Cuando la plataforma publique actividad, este resumen se actualizará con datos reales.
                  </p>
                </div>
              ) : (
                <dl className="mt-5 grid grid-cols-2 gap-x-5 gap-y-6">
                  <div><dt className="text-sm text-[#c5d0d7]">Organizaciones</dt><dd className="mt-1 text-2xl font-semibold text-[#80d8ff]">{stats.orgsCount}</dd></div>
                  <div><dt className="text-sm text-[#c5d0d7]">Miembros</dt><dd className="mt-1 text-2xl font-semibold text-[#80d8ff]">{stats.membersCount}</dd></div>
                  <div><dt className="text-sm text-[#c5d0d7]">Misiones</dt><dd className="mt-1 text-2xl font-semibold text-[#b9f4e4]">{stats.missionsCount}</dd></div>
                  <div><dt className="text-sm text-[#c5d0d7]">Especies</dt><dd className="mt-1 text-2xl font-semibold text-[#b9f4e4]">{stats.speciesCount}</dd></div>
                  <div><dt className="text-sm text-[#c5d0d7]">Donaciones registradas</dt><dd className="mt-1 text-2xl font-semibold text-white">{stats.donationsCount}</dd></div>
                  <div><dt className="text-sm text-[#c5d0d7]">Monto registrado</dt><dd className="mt-1 text-2xl font-semibold text-white">{new Intl.NumberFormat('es-CL', { style: 'currency', currency: 'CLP', maximumFractionDigits: 0 }).format(stats.totalDonated)}</dd></div>
                </dl>
              )}
            </section>
          </div>
        </section>



        {/* CTA Bottom Banner */}
        <section className="relative overflow-hidden bg-[#101416] py-20">
          <div className="max-w-4xl mx-auto px-6 text-center relative z-10">
            <h2 className="text-3xl md:text-5xl font-extrabold text-white font-headline mb-6">
              ¿Listo para llevar el impacto de tu ONG al siguiente nivel?
            </h2>
            <p className="text-base md:text-lg text-[#d3dbe3] mb-8 max-w-xl mx-auto">
              Conoce las herramientas de Impacta+ y revisa si se ajustan al trabajo de tu organización.
            </p>
            <button
              onClick={() => setShowDemoModal(true)}
              className="inline-flex min-h-12 items-center gap-3 rounded-lg bg-[#80d8ff] px-8 font-bold text-[#001d32] hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#80d8ff]"
            >
              <span>Solicitar demo</span>
              <ArrowRight className="w-5 h-5" />
            </button>
          </div>
        </section>

        </main>

        {/* Footer */}
        <footer className="mt-auto border-t border-[#2a2a2a]/60 bg-[#0e0e0e]/90 backdrop-blur-md py-12 text-xs text-[#bec7d3]">
          <div className="max-w-7xl mx-auto px-6 flex flex-col md:flex-row items-center justify-between gap-6">
            <div className="flex items-center gap-3">
              <img src="/logo.png" alt="Impacta+" className="w-6 h-6 object-contain" />
              <span className="font-bold text-white font-headline">Impacta+</span>
              <span>— Organizaciones y comunidades por la conservación</span>
            </div>
            <div className="flex flex-col sm:flex-row items-center gap-2 sm:gap-4 text-center sm:text-right">
              <span>© {new Date().getFullYear()} Impacta+. Todos los derechos reservados.</span>
              {/* Pendiente de definir: correo oficial y enlaces a privacidad y términos legales. */}
              <span className="text-[#bec7d3]">Contacto y enlaces legales: próximamente</span>
              <span className="hidden sm:inline text-[#2a2a2a]">|</span>
              <span className="inline-flex items-center gap-1.5 text-[#95ccff]/90 font-medium">
                Operado por{' '}
                <a
                  href="https://pinguinoseguro.cl"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-11 items-center text-white hover:text-[#b9f4e4] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#80d8ff] font-semibold"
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
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/85 p-4">
          <div role="dialog" aria-modal="true" aria-labelledby="demo-modal-title" className="relative my-auto w-full max-w-md rounded-2xl border border-[#45545a] bg-[#151b1e] p-6 shadow-2xl sm:p-8">
            <button
              onClick={() => setShowDemoModal(false)}
              aria-label="Cerrar solicitud de demo"
              className="absolute right-4 top-4 flex min-h-11 min-w-11 items-center justify-center rounded-lg text-[#d3dbe3] hover:bg-[#263136] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#80d8ff]"
            >
              <span aria-hidden="true">×</span>
            </button>

            {demoSubmitted ? (
              <div className="text-center py-8">
                <div className="w-16 h-16 rounded-full bg-[#00d4aa]/20 text-[#00d4aa] flex items-center justify-center mx-auto mb-4 text-3xl font-bold">
                  ✓
                </div>
                <h3 id="demo-modal-title" className="mb-2 text-2xl font-bold text-white">Solicitud registrada</h3>
                <p className="text-sm text-[#d3dbe3]">
                  Tu solicitud quedó registrada en Impacta+.
                </p>
              </div>
            ) : (
              <div>
                <div className="flex items-center gap-3 mb-6">
                  <img src="/logo.png" alt="Impacta+" className="w-8 h-8 object-contain" />
                  <h3 id="demo-modal-title" className="font-headline text-2xl font-bold text-white">Solicitar demo</h3>
                </div>
                <p className="mb-6 text-sm leading-relaxed text-[#d3dbe3]">
                  Deja tus datos y registra una solicitud de demo para tu organización.
                </p>

                <form onSubmit={handleDemoSubmit} className="space-y-4">
                  <div>
                    <label htmlFor="demo-name" className="mb-1 block text-sm font-semibold text-[#d3dbe3]">Nombre completo</label>
                    <input
                      id="demo-name"
                      type="text"
                      required
                      value={demoForm.name}
                      onChange={(e) => setDemoForm({ ...demoForm, name: e.target.value })}
                      autoComplete="name"
                      placeholder="Tu nombre"
                      className="min-h-12 w-full rounded-lg border border-[#596971] bg-[#0e0e0e] px-4 text-white placeholder:text-[#aebbc3] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#80d8ff]"
                    />
                  </div>

                  <div>
                    <label htmlFor="demo-org" className="mb-1 block text-sm font-semibold text-[#d3dbe3]">Organización</label>
                    <input
                      id="demo-org"
                      type="text"
                      required
                      value={demoForm.org}
                      onChange={(e) => setDemoForm({ ...demoForm, org: e.target.value })}
                      autoComplete="organization"
                      placeholder="Nombre de tu organización"
                      className="min-h-12 w-full rounded-lg border border-[#596971] bg-[#0e0e0e] px-4 text-white placeholder:text-[#aebbc3] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#80d8ff]"
                    />
                  </div>

                  <div>
                    <label htmlFor="demo-email" className="mb-1 block text-sm font-semibold text-[#d3dbe3]">Correo electrónico</label>
                    <input
                      id="demo-email"
                      type="email"
                      required
                      value={demoForm.email}
                      onChange={(e) => setDemoForm({ ...demoForm, email: e.target.value })}
                      autoComplete="email"
                      placeholder="Correo de tu organización"
                      className="min-h-12 w-full rounded-lg border border-[#596971] bg-[#0e0e0e] px-4 text-white placeholder:text-[#aebbc3] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#80d8ff]"
                    />
                  </div>

                  <div>
                    <label htmlFor="demo-phone" className="mb-1 block text-sm font-semibold text-[#d3dbe3]">Teléfono (opcional)</label>
                    <input
                      id="demo-phone"
                      type="tel"
                      value={demoForm.phone}
                      onChange={(e) => setDemoForm({ ...demoForm, phone: e.target.value })}
                      autoComplete="tel"
                      placeholder="Número de contacto"
                      className="min-h-12 w-full rounded-lg border border-[#596971] bg-[#0e0e0e] px-4 text-white placeholder:text-[#aebbc3] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#80d8ff]"
                    />
                  </div>

                  {demoError && (
                    <div role="alert" className="rounded-lg border border-red-300 bg-red-950 px-4 py-3 text-sm text-red-100">
                      {demoError}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={demoSubmitting}
                    className="mt-2 min-h-12 w-full rounded-lg bg-[#80d8ff] font-bold text-[#001d32] hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#80d8ff] disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {demoSubmitting ? 'Enviando…' : 'Solicitar demo'}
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
