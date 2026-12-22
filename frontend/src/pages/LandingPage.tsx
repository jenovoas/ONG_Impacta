import React from 'react';
import { Link } from 'react-router-dom';
import { EarthBackground } from '../components/Background/EarthBackground';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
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

const HELP_CHOICES = [
  {
    id: 'campaign',
    title: 'Apoyar una campaña',
    icon: Heart,
    panelTitle: 'Acompaña una causa cercana.',
    panelContent: <>Empieza por <a href="#impact" className="font-semibold text-[#80d8ff] underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-[#80d8ff]">revisar la actividad pública</a> de Impacta+ y elige dónde quieres involucrarte.</>,
  },
  {
    id: 'share',
    title: 'Invitar a más personas',
    icon: Users,
    panelTitle: 'Haz que una causa llegue más lejos.',
    panelContent: 'Cuando encuentres una iniciativa que te importe, comparte su información con las personas cercanas.',
  },
  {
    id: 'learn',
    title: 'Conocer el trabajo',
    icon: Compass,
    panelTitle: 'Conoce quién cuida el territorio.',
    panelContent: 'Explora la actividad pública disponible y conoce las herramientas que usan las organizaciones.',
  },
] as const;

export const LandingPage: React.FC = () => {
  const landingRef = React.useRef<HTMLDivElement>(null);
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
    gsap.registerPlugin(ScrollTrigger);
    const media = gsap.matchMedia();
    media.add('(prefers-reduced-motion: no-preference)', () => {
      gsap.to('.earth-scroll-layer', {
        xPercent: 3,
        yPercent: -5,
        scale: 1.08,
        rotation: 1.5,
        ease: 'none',
        scrollTrigger: { trigger: landingRef.current, start: 'top top', end: 'bottom bottom', scrub: 1.2 },
      });
      gsap.fromTo('.modules-editorial > div', { x: 14, autoAlpha: 0.84 }, {
        x: 0, autoAlpha: 1, ease: 'none',
        scrollTrigger: { trigger: '#modules', start: 'top 82%', end: 'top 35%', scrub: 0.7 },
      });
      gsap.fromTo('.lower-reveal', { x: -22, autoAlpha: 0.65 }, {
        x: 0, autoAlpha: 1, duration: 0.8, stagger: 0.12, ease: 'power2.out',
        scrollTrigger: { trigger: '#why-us', start: 'top 72%', once: true },
      });
    }, landingRef);
    return () => media.revert();
  }, []);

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
  const selectedHelpChoice = HELP_CHOICES.find((choice) => choice.id === helpChoice) ?? HELP_CHOICES[0];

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
    <div ref={landingRef} className="relative min-h-screen overflow-x-clip bg-transparent text-[#e5e2e1] font-sans selection:bg-[#00a8ff]/30 selection:text-[#95ccff]">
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
              <a href="#modules" className="flex min-h-11 min-w-11 items-center justify-center px-1 hover:text-[#80d8ff]">Qué hacemos</a>
              <a href="#how-it-works" className="flex min-h-11 min-w-11 items-center justify-center px-1 hover:text-[#80d8ff]">Cómo funciona</a>
              <a href="#why-us" className="flex min-h-11 min-w-11 items-center justify-center px-1 hover:text-[#80d8ff]">Por qué Impacta+</a>
              <a href="#impact" className="flex min-h-11 min-w-11 items-center justify-center px-1 hover:text-[#80d8ff]">Impacto</a>
              <Link to="/normativa" className="flex min-h-11 min-w-11 items-center justify-center px-1 hover:text-[#80d8ff]">Normativa</Link>
            </nav>

            {/* Actions */}
            <div className="flex shrink-0 items-center gap-1 sm:gap-2">
              <Link
                to="/login"
                className="flex min-h-11 items-center whitespace-nowrap rounded-lg px-2 text-xs font-semibold text-[#e5e2e1] hover:bg-[#1c1b1b] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#80d8ff] sm:px-3 sm:text-sm"
              >
                Ingresar
              </Link>
              <Link to="/login" className="hidden min-h-11 items-center whitespace-nowrap px-2 text-xs font-medium text-[#c2d4de] underline decoration-white/30 underline-offset-4 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#80d8ff] sm:inline-flex sm:text-sm">
                Crear mi página P2P
              </Link>
            </div>
          </div>
        </header>

        <main id="main-content">
        <section id="hero" className="relative isolate min-h-[calc(100svh-5rem)] py-14 sm:py-20 md:flex md:items-center md:py-24">
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-0 bg-[radial-gradient(ellipse_at_28%_48%,rgba(3,12,20,.94)_0%,rgba(3,12,20,.78)_38%,rgba(3,12,20,.18)_75%,transparent_100%)]" />
          <div className="relative z-10 mx-auto grid w-full max-w-7xl items-center gap-5 px-4 sm:px-6 md:grid-cols-[minmax(0,0.95fr)_minmax(18rem,1.05fr)]">
            <div className="max-w-2xl text-left">
            {/* Pill Badge */}
            <div className="mb-7 inline-flex items-center gap-2 rounded-full border border-[#9bdfff]/25 bg-[#07131b]/75 px-4 py-2 text-xs font-semibold text-[#b9f4e4] backdrop-blur-md">
              <span className="h-2 w-2 rounded-full bg-[#00d4aa]" />
              <span>Organizaciones y comunidades cuidando su territorio</span>
            </div>

            <div className="text-readability-glow hero-copy-glow mb-8">
            <h1 className="hero-enter hero-enter-2 mb-7 max-w-2xl font-headline text-4xl font-extrabold leading-[1.08] tracking-tight text-white sm:text-5xl md:text-6xl">
              Cada aporte suma vida real al territorio
            </h1>

            <p className="hero-enter hero-enter-3 max-w-xl text-base leading-relaxed text-[#d3dbe3] sm:text-lg">
              Conecta con iniciativas de conservación, conoce el trabajo de las organizaciones y encuentra una forma concreta de participar.
            </p>
            </div>

            <div className="hero-enter hero-enter-4 mb-2 flex flex-col items-start gap-3 sm:flex-row sm:items-center">
              <a href="#impact" className="flex min-h-12 w-full items-center justify-center rounded-lg bg-[#80d8ff] px-7 text-base font-bold text-[#001d32] shadow-[0_12px_35px_rgba(0,168,255,0.25)] transition duration-200 hover:-translate-y-0.5 hover:bg-white active:translate-y-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#80d8ff] sm:w-auto">
                Ver actividad pública
              </a>
              <a href="#how-it-works" className="flex min-h-11 items-center gap-2 px-1 text-sm font-semibold text-[#d3dbe3] underline decoration-white/35 underline-offset-4 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#80d8ff]">Conocer cómo participar <ChevronDown aria-hidden="true" className="h-4 w-4" /></a>
            </div>
            </div>
            <div aria-hidden="true" className="hidden min-h-[18rem] md:block" />
          </div>
        </section>

        {/* Product Modules Section */}
                {/* Cómo funciona */}
        <section id="how-it-works" className="relative isolate overflow-hidden py-20 md:py-28">
          <div className="max-w-7xl mx-auto px-6 relative z-10">
            <div className="text-readability-glow how-heading-glow mb-9 max-w-3xl">
              <span className="mb-4 inline-flex rounded-full border border-[#00d4aa]/30 bg-[#00d4aa]/10 px-3 py-1 text-xs font-bold text-[#b9f4e4]">Participar a tu manera</span>
              <h2 className="mb-4 text-3xl font-extrabold tracking-tight text-white md:text-5xl">¿Cómo puedes ayudar?</h2>
              <p className="max-w-2xl text-lg text-[#d3dbe3]">Cada persona puede acercarse al cuidado del territorio de una forma distinta.</p>
            </div>
            <div className="grid overflow-hidden rounded-3xl border border-[#9bdfff]/20 bg-[#06131d]/65 shadow-[0_24px_80px_rgba(0,7,14,.24)] backdrop-blur-xl md:grid-cols-[minmax(14rem,.78fr)_minmax(0,1.22fr)]" role="group" aria-label="Formas de participar">
              <div role="tablist" aria-label="Formas de participar" className="border-b border-white/10 md:border-b-0 md:border-r">
              {HELP_CHOICES.map((choice) => {
                const Icon = choice.icon;
                const active = selectedHelpChoice.id === choice.id;
                return <button key={choice.id} id={`help-tab-${choice.id}`} type="button" role="tab" aria-selected={active} aria-controls="help-detail" tabIndex={active ? 0 : -1} onKeyDown={(event) => {
                  if (!['ArrowDown', 'ArrowRight', 'ArrowUp', 'ArrowLeft', 'Home', 'End'].includes(event.key)) return;
                  event.preventDefault();
                  const current = HELP_CHOICES.findIndex((item) => item.id === choice.id);
                  const next = event.key === 'Home' ? 0 : event.key === 'End' ? HELP_CHOICES.length - 1 : (current + (event.key === 'ArrowDown' || event.key === 'ArrowRight' ? 1 : HELP_CHOICES.length - 1)) % HELP_CHOICES.length;
                  const nextChoice = HELP_CHOICES[next];
                  setHelpChoice(nextChoice.id);
                  document.getElementById(`help-tab-${nextChoice.id}`)?.focus();
                }} onClick={() => setHelpChoice(choice.id)} className={`flex min-h-16 w-full items-center gap-4 border-b border-white/10 px-5 py-4 text-left transition-colors duration-300 focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[#80d8ff] ${active ? 'bg-[#0a2938]/90 text-white' : 'text-[#c7d4dc] hover:bg-white/5 hover:text-white'}`}>
                  <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${active ? 'bg-[#80d8ff]/15 text-[#80d8ff]' : 'bg-white/5 text-[#b9f4e4]'}`}><Icon aria-hidden="true" className="h-5 w-5" /></span>
                  <span className="flex-1 text-base font-semibold">{choice.title}</span>
                  {active && <span aria-hidden="true" className="h-2 w-2 rounded-full bg-[#80d8ff] shadow-[0_0_14px_#80d8ff]" />}
                </button>;
              })}
              </div>
              <div key={selectedHelpChoice.id} id="help-detail" role="tabpanel" aria-labelledby={`help-tab-${selectedHelpChoice.id}`} aria-live="polite" className="help-panel relative flex min-h-56 flex-col justify-center overflow-hidden p-7 sm:p-10">
                <span aria-hidden="true" className="pointer-events-none absolute -right-8 -top-10 h-56 w-56 rounded-full border border-[#80d8ff]/15 bg-[radial-gradient(circle,rgba(0,168,255,.2),transparent_68%)]" />
                <span className="relative mb-4 inline-flex items-center gap-2 text-sm font-semibold text-[#9fe8dd]"><span className="h-px w-8 bg-current" />Una forma de empezar</span>
                <h3 className="relative mb-3 max-w-lg font-headline text-2xl font-bold text-white sm:text-3xl">{selectedHelpChoice.panelTitle}</h3>
                <p className="relative max-w-lg text-base leading-relaxed text-[#d3dbe3]">{selectedHelpChoice.panelContent}</p>
              </div>
            </div>
          </div>
        </section>

<section id="modules" className="modules-editorial relative isolate border-y border-[#9bdfff]/10 bg-[radial-gradient(ellipse_at_50%_0%,rgba(0,168,255,.12),transparent_60%)] py-20 md:py-28">
          <div className="max-w-7xl mx-auto px-6">
            <div className="mb-12 max-w-2xl">
              <h2 className="mb-3 text-sm font-bold text-[#9fe8dd]">Módulos integrados</h2>
              <h3 className="text-3xl md:text-4xl font-bold text-white font-headline">
                Herramientas para organizar el trabajo de tu ONG
              </h3>
            </div>

            <div className="grid grid-cols-1 gap-px overflow-hidden rounded-3xl border border-[#9bdfff]/20 bg-[#9bdfff]/15 sm:grid-cols-2 lg:grid-cols-4">
              {/* Card 1 */}
              <div className="group flex flex-col justify-between bg-[#06131d]/78 p-7 backdrop-blur-xl transition-colors hover:bg-[#092131]/90 sm:p-8">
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
                  className="mt-6 inline-flex min-h-11 items-center gap-2 text-sm font-medium text-[#bdd1db] underline decoration-white/25 underline-offset-4 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#80d8ff]"
                >
                  <span>Solicitar demo</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>

              {/* Card 2 */}
              <div className="group flex flex-col justify-between bg-[#06131d]/78 p-7 backdrop-blur-xl transition-colors hover:bg-[#092131]/90 sm:p-8">
                <div>
                  <div className="w-12 h-12 rounded-xl bg-[#00d4aa]/10 border border-[#00d4aa]/20 flex items-center justify-center text-[#00d4aa] mb-6 group-hover:scale-110 transition-transform">
                    <Users className="w-6 h-6" />
                  </div>
                  <h4 className="text-xl font-bold text-white mb-3 font-headline">Personas y equipos</h4>
                  <p className="text-sm text-[#bec7d3] leading-relaxed">
                    Directorio interno para organizar socios y miembros del equipo. La inscripción pública de voluntariado está pendiente por implementar y forma parte de la hoja de ruta.
                  </p>
                </div>
                <button
                  onClick={() => setShowDemoModal(true)}
                  className="mt-6 inline-flex min-h-11 items-center gap-2 text-sm font-medium text-[#bdd1db] underline decoration-white/25 underline-offset-4 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#80d8ff]"
                >
                  <span>Solicitar demo</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>

              {/* Card 3 */}
              <div className="group flex flex-col justify-between bg-[#06131d]/78 p-7 backdrop-blur-xl transition-colors hover:bg-[#092131]/90 sm:p-8">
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
                  className="mt-6 inline-flex min-h-11 items-center gap-2 text-sm font-medium text-[#bdd1db] underline decoration-white/25 underline-offset-4 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#80d8ff]"
                >
                  <span>Solicitar demo</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>

              {/* Card 4 */}
              <div className="group flex flex-col justify-between bg-[#06131d]/78 p-7 backdrop-blur-xl transition-colors hover:bg-[#092131]/90 sm:p-8">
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
                  className="mt-6 inline-flex min-h-11 items-center gap-2 text-sm font-medium text-[#bdd1db] underline decoration-white/25 underline-offset-4 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#80d8ff]"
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
        <section id="why-us" className="relative overflow-hidden border-b border-[#9bdfff]/10 bg-[radial-gradient(ellipse_at_72%_48%,rgba(0,212,170,.08),transparent_56%)] py-24 md:py-32">
          <div className="max-w-7xl mx-auto px-6 relative z-10">
            <div className="text-readability-glow text-center mb-16">
              <span className="inline-block px-3 py-1 rounded-full bg-[#00d4aa]/10 text-[#00d4aa] text-xs font-bold mb-4">Diferencia</span>
              <h2 className="text-3xl md:text-5xl font-extrabold tracking-tight mb-4 font-headline">
                Herramientas para coordinar el trabajo de conservación
              </h2>
              <p className="max-w-2xl mx-auto text-lg text-[#d3dbe3]">
                Impacta+ reúne herramientas para ordenar la operación de organizaciones sociales y ambientales.
              </p>
            </div>

            <div className="grid md:grid-cols-2 gap-6">
              <div className="lower-reveal rounded-2xl border border-[#9bdfff]/20 bg-[#06131d]/76 p-8 backdrop-blur-xl transition-colors hover:border-[#80d8ff]/45">
                <div className="w-12 h-12 rounded-xl bg-[#00a8ff]/10 flex items-center justify-center mb-4">
                  <ShieldCheck className="w-6 h-6 text-[#00a8ff]" />
                </div>
                <h3 className="text-xl font-bold mb-2">Cada organización en su espacio</h3>
                <p className="text-sm leading-relaxed text-[#d3dbe3]">
                  El acceso se limita a la organización asociada a la sesión y al rol de cada usuario.
                </p>
              </div>

              <div className="lower-reveal rounded-2xl border border-[#9bdfff]/20 bg-[#06131d]/76 p-8 backdrop-blur-xl transition-colors hover:border-[#80d8ff]/45">
                <div className="w-12 h-12 rounded-xl bg-[#00d4aa]/10 flex items-center justify-center mb-4">
                  <Compass className="w-6 h-6 text-[#00d4aa]" />
                </div>
                <h3 className="text-xl font-bold mb-2">Diseñado para terreno</h3>
                <p className="text-sm leading-relaxed text-[#d3dbe3]">
                  Herramientas para organizar actividades y tareas de terreno desde un mismo espacio.
                </p>
              </div>

              <div className="lower-reveal rounded-2xl border border-[#9bdfff]/20 bg-[#06131d]/76 p-8 backdrop-blur-xl transition-colors hover:border-[#80d8ff]/45">
                <div className="w-12 h-12 rounded-xl bg-[#00a8ff]/10 flex items-center justify-center mb-4">
                  <DollarSign className="w-6 h-6 text-[#00a8ff]" />
                </div>
                <h3 className="text-xl font-bold mb-2">Donaciones y pagos en línea</h3>
                <p className="text-sm leading-relaxed text-[#d3dbe3]">
                  Este módulo está pendiente por implementar y forma parte de la hoja de ruta.
                </p>
              </div>

              <div className="lower-reveal rounded-2xl border border-[#9bdfff]/20 bg-[#06131d]/76 p-8 backdrop-blur-xl transition-colors hover:border-[#80d8ff]/45">
                <div className="w-12 h-12 rounded-xl bg-[#00d4aa]/10 flex items-center justify-center mb-4">
                  <Users className="w-6 h-6 text-[#00d4aa]" />
                </div>
                <h3 className="text-xl font-bold mb-2">Personas y voluntariado</h3>
                <p className="text-sm leading-relaxed text-[#d3dbe3]">
                  Organiza el directorio interno de miembros. La inscripción pública de voluntariado está pendiente por implementar y forma parte de la hoja de ruta.
                </p>
              </div>
            </div>
          </div>
        </section>

<section id="impact" className="relative border-b border-white/15 bg-[radial-gradient(ellipse_at_28%_50%,rgba(0,168,255,.1),transparent_60%)] py-20">
          <div className="max-w-7xl mx-auto px-6 grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
            <div className="impact-copy-glow text-readability-glow">
              <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-[#00d4aa]/10 text-[#00d4aa] text-xs font-bold mb-4 border border-[#00d4aa]/20">
                <ShieldCheck className="w-4 h-4" />
                <span>Transparencia y cuidado</span>
              </div>
              <h3 className="text-3xl md:text-5xl font-extrabold text-white font-headline mb-6 leading-tight">
                Conoce el trabajo y cuida la confianza
              </h3>
              <p className="mb-6 text-base leading-relaxed text-[#d3dbe3]">
                Consulta la actividad pública que las organizaciones comparten y conoce cómo organizan el trabajo de conservación en terreno. Los registros de aportes se mantienen vinculados a cada organización.
              </p>
              <ul className="space-y-4">
                <li className="flex items-start gap-3">
                  <CheckCircle2 className="w-5 h-5 text-[#00d4aa] shrink-0 mt-0.5" />
                  <span className="text-sm text-[#e5e2e1]">Actividad pública disponible cuando la organización la comparte</span>
                </li>
                <li className="flex items-start gap-3">
                  <CheckCircle2 className="w-5 h-5 text-[#00d4aa] shrink-0 mt-0.5" />
                  <span className="text-sm text-[#e5e2e1]">Registros de aportes asociados a cada organización</span>
                </li>
                <li className="flex items-start gap-3">
                  <CheckCircle2 className="w-5 h-5 text-[#00d4aa] shrink-0 mt-0.5" />
                  <span className="text-sm text-[#e5e2e1]">Actividades y tareas de terreno organizadas por sus equipos</span>
                </li>
              </ul>
            </div>

            <section className="rounded-2xl border border-[#9bdfff]/25 bg-[#06131d]/85 p-6 shadow-[0_20px_70px_rgba(0,8,18,.25)] backdrop-blur-xl sm:p-8" aria-labelledby="public-activity-heading">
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
        <section className="relative overflow-hidden border-y border-[#9bdfff]/15 bg-[radial-gradient(ellipse_at_50%_100%,rgba(0,168,255,.17),rgba(4,16,24,.55)_58%,transparent_100%)] py-20">
          <div className="text-readability-glow mx-auto max-w-4xl px-6 text-center relative z-10">
            <h2 className="text-3xl md:text-5xl font-extrabold text-white font-headline mb-6">
              ¿Quieres conocer el trabajo que ya está en marcha?
            </h2>
            <p className="text-base md:text-lg text-[#d3dbe3] mb-8 max-w-xl mx-auto">
              Mira la actividad pública y encuentra una forma de acercarte a las iniciativas.
            </p>
            <a href="#impact" className="inline-flex min-h-12 items-center gap-3 rounded-lg bg-[#80d8ff] px-8 font-bold text-[#001d32] shadow-[0_12px_35px_rgba(0,168,255,.25)] hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#80d8ff]">Ver actividad pública <ArrowRight aria-hidden="true" className="h-5 w-5" /></a>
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
              <Link to="/normativa" className="inline-flex min-h-11 items-center font-semibold text-[#95ccff] underline decoration-[#95ccff]/40 underline-offset-4 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#80d8ff]">
                Normativa flora y fauna
              </Link>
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
