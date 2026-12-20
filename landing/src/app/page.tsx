async function getPublicStats() {
  try {
    const res = await fetch(`${process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:3001'}/organizations/public-stats`, {
      next: { revalidate: 60 },
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

import DemoButton from "@/components/DemoButton";

export default async function LandingPage() {
  const appDashboardUrl = "https://impacta.pinguinoseguro.cl/dashboard";
  const stats = await getPublicStats();

  const speciesCount = stats?.speciesCount ?? 0;
  const donationsTotal = stats?.totalDonated ?? 0;
  const donationsCount = stats?.donationsCount ?? 0;
  const missionsCount = stats?.missionsCount ?? 0;
  const orgsCount = stats?.orgsCount ?? 0;
  const membersCount = stats?.membersCount ?? 0;

  const hasPublishedActivity = stats !== null && Object.values(stats).some((value) => Number(value) > 0);
  const formatCurrency = (n: number) => `$${n.toLocaleString('es-CL')}`;

  return (
    <div className="min-h-screen bg-[#0e0e0e] text-[#e5e2e1] flex flex-col font-sans">
      {/* Top Navbar */}
      <header className="sticky top-0 z-50 backdrop-blur-xl bg-[#0e0e0e]/80 border-b border-[#2a2a2a]/60 transition-all">
        <div className="max-w-7xl mx-auto px-6 h-20 flex items-center justify-between">
          {/* Brand Logo */}
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#00a8ff] to-[#00d4aa] flex items-center justify-center shadow-lg shadow-[#00a8ff]/20">
              <span className="material-symbols-outlined text-[#003352] text-2xl font-bold">eco</span>
            </div>
            <div className="flex flex-col">
              <span className="text-xl font-bold tracking-tight text-white flex items-center gap-0.5 font-headline">
                Impacta<span className="text-[#00d4aa] font-extrabold">+</span>
              </span>
              <span className="text-[10px] tracking-widest uppercase text-[#bec7d3]/70 font-semibold">
                Digital Steward
              </span>
            </div>
          </div>

          {/* Navigation Links */}
          <nav className="hidden md:flex items-center gap-8 text-sm font-medium text-[#bec7d3]">
            <a href="#modules" className="inline-flex min-h-11 items-center hover:text-[#00a8ff] transition-colors">Módulos</a>
            <a href="#impact" className="inline-flex min-h-11 items-center hover:text-[#00a8ff] transition-colors">Impacto Vivo</a>
          </nav>

          {/* Actions */}
          <div className="flex items-center gap-1 sm:gap-4">
            <a
              href={`${appDashboardUrl}/login`}
              className="hidden sm:inline-flex min-h-11 items-center text-sm font-semibold px-5 py-3 rounded-lg text-[#e5e2e1] hover:text-white hover:bg-[#1c1b1b] transition-all"
            >
              Iniciar Sesión
            </a>
            <a
              href={`${appDashboardUrl}/login`}
              className="min-h-11 text-sm font-semibold px-4 sm:px-5 py-3 rounded-lg bg-gradient-to-r from-[#00a8ff] to-[#00d4aa] text-[#003352] hover:opacity-90 transition-opacity shadow-md shadow-[#00a8ff]/20 flex items-center gap-2"
            >
              <span>Acceso ONG</span>
              <span className="material-symbols-outlined hidden text-lg sm:inline-flex">arrow_forward</span>
            </a>
          </div>
        </div>
      </header>

      <main id="main-content">
      {/* Hero Section */}
      <section className="relative overflow-hidden pt-20 pb-28 md:pt-32 md:pb-40 border-b border-[#2a2a2a]/40">
        {/* Ambient Glow */}
        <div className="absolute top-1/4 left-1/2 -translate-x-1/2 w-[600px] h-[400px] bg-gradient-to-tr from-[#00a8ff]/15 to-[#00d4aa]/15 blur-[120px] rounded-full pointer-events-none" />

        <div className="max-w-7xl mx-auto px-6 relative z-10 text-center">
          {/* Pill Badge */}
          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-[#1c1b1b] border border-[#2a2a2a] mb-8 text-xs font-semibold text-[#00d4aa]">
            <span className="w-2 h-2 rounded-full bg-[#00d4aa] animate-pulse" />
            <span>SaaS Multi-tenant para Conservación & ONGs Ecológicas</span>
          </div>

          <h1 className="text-4xl md:text-6xl lg:text-7xl font-extrabold tracking-tight text-white max-w-4xl mx-auto leading-[1.1] font-headline mb-8">
            Herramientas claras para coordinar el trabajo de tu organización.
          </h1>

          <p className="text-lg md:text-xl text-[#bec7d3] max-w-2xl mx-auto mb-10 leading-relaxed">
            Impacta+ reúne herramientas para ordenar personas, campañas, biodiversidad y trabajo en terreno desde un mismo espacio.
          </p>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-4 mb-16">
            <DemoButton variant="hero" />
            <a
              href="#modules"
              className="w-full sm:w-auto px-8 py-4 rounded-xl bg-[#1c1b1b] border border-[#2a2a2a] text-[#e5e2e1] font-semibold text-base hover:bg-[#20201f] transition-all flex items-center justify-center gap-2"
            >
              <span>Explorar Funcionalidades</span>
              <span className="material-symbols-outlined text-xl">expand_more</span>
            </a>
          </div>


        </div>
      </section>

      {/* Product Modules Section */}
      <section id="modules" className="py-24 bg-[#131313] border-b border-[#2a2a2a]/40">
        <div className="max-w-7xl mx-auto px-6">
          <div className="text-center max-w-2xl mx-auto mb-16">
            <h2 className="text-xs uppercase font-bold tracking-widest text-[#00d4aa] mb-3">Módulos Integrados</h2>
            <h3 className="text-3xl md:text-4xl font-bold text-white font-headline">
              Herramientas para organizar el trabajo de tu ONG
            </h3>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            {/* Card 1 */}
            <div className="p-8 rounded-2xl bg-[#1c1b1b] border border-[#2a2a2a] hover:border-[#00a8ff]/50 transition-all group flex flex-col justify-between">
              <div>
                <div className="w-12 h-12 rounded-xl bg-[#00a8ff]/10 border border-[#00a8ff]/20 flex items-center justify-center text-[#00a8ff] mb-6 group-hover:scale-110 transition-transform">
                  <span className="material-symbols-outlined text-2xl">payments</span>
                </div>
                <h4 className="text-xl font-bold text-white mb-3 font-headline">Donaciones y pagos en línea</h4>
                <p className="text-sm text-[#bec7d3] leading-relaxed">
                  La gestión de donaciones y los pagos en línea están pendientes por implementar y forman parte de la hoja de ruta.
                </p>
              </div>
              <div className="mt-8 pt-4 border-t border-[#2a2a2a]/50 text-xs font-semibold text-[#00a8ff] flex items-center gap-1">
                <span>Auditoría transparente</span>
                <span className="material-symbols-outlined text-sm">arrow_forward</span>
              </div>
            </div>

            {/* Card 2 */}
            <div className="p-8 rounded-2xl bg-[#1c1b1b] border border-[#2a2a2a] hover:border-[#00d4aa]/50 transition-all group flex flex-col justify-between">
              <div>
                <div className="w-12 h-12 rounded-xl bg-[#00d4aa]/10 border border-[#00d4aa]/20 flex items-center justify-center text-[#00d4aa] mb-6 group-hover:scale-110 transition-transform">
                  <span className="material-symbols-outlined text-2xl">group</span>
                </div>
                <h4 className="text-xl font-bold text-white mb-3 font-headline">Gestión de Socios</h4>
                <p className="text-sm text-[#bec7d3] leading-relaxed">
                  Directorio interno para organizar socios y miembros del equipo. La inscripción pública de voluntariado está pendiente por implementar y forma parte de la hoja de ruta.
                </p>
              </div>
              <div className="mt-8 pt-4 border-t border-[#2a2a2a]/50 text-xs font-semibold text-[#00d4aa] flex items-center gap-1">
                <span>Control de roles y accesos</span>
                <span className="material-symbols-outlined text-sm">arrow_forward</span>
              </div>
            </div>

            {/* Card 3 */}
            <div className="p-8 rounded-2xl bg-[#1c1b1b] border border-[#2a2a2a] hover:border-[#ffb877]/50 transition-all group flex flex-col justify-between">
              <div>
                <div className="w-12 h-12 rounded-xl bg-[#ffb877]/10 border border-[#ffb877]/20 flex items-center justify-center text-[#ffb877] mb-6 group-hover:scale-110 transition-transform">
                  <span className="material-symbols-outlined text-2xl">pets</span>
                </div>
                <h4 className="text-xl font-bold text-white mb-3 font-headline">Biblioteca de Especies</h4>
                <p className="text-sm text-[#bec7d3] leading-relaxed">
                  Registro de flora y fauna en conservación, clasificación según estado UICN y repositorio multimedia.
                </p>
              </div>
              <div className="mt-8 pt-4 border-t border-[#2a2a2a]/50 text-xs font-semibold text-[#ffb877] flex items-center gap-1">
                <span>Almacenamiento MinIO seguro</span>
                <span className="material-symbols-outlined text-sm">arrow_forward</span>
              </div>
            </div>

            {/* Card 4 */}
            <div className="p-8 rounded-2xl bg-[#1c1b1b] border border-[#2a2a2a] hover:border-[#00a8ff]/50 transition-all group flex flex-col justify-between">
              <div>
                <div className="w-12 h-12 rounded-xl bg-[#00a8ff]/10 border border-[#00a8ff]/20 flex items-center justify-center text-[#00a8ff] mb-6 group-hover:scale-110 transition-transform">
                  <span className="material-symbols-outlined text-2xl">explore</span>
                </div>
                <h4 className="text-xl font-bold text-white mb-3 font-headline">Misiones de Campo</h4>
                <p className="text-sm text-[#bec7d3] leading-relaxed">
                  Coordinación geoespacial de cuadrillas, tareas de reforestación, limpieza de hábitats y rescate animal.
                </p>
              </div>
              <div className="mt-8 pt-4 border-t border-[#2a2a2a]/50 text-xs font-semibold text-[#00a8ff] flex items-center gap-1">
                <span>Geolocalización en mapa</span>
                <span className="material-symbols-outlined text-sm">arrow_forward</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Live Impact Feature Highlight */}
      <section id="impact" className="py-24 bg-[#0e0e0e] border-b border-[#2a2a2a]/40">
        <div className="max-w-7xl mx-auto px-6 grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
          <div>
            <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-[#00d4aa]/10 text-[#00d4aa] text-xs font-bold mb-4 border border-[#00d4aa]/20">
              <span className="material-symbols-outlined text-sm">verified</span>
              <span>Aislamiento por Organización (Multi-Tenant)</span>
            </div>
            <h3 className="text-3xl md:text-5xl font-extrabold text-white font-headline mb-6 leading-tight">
              Seguridad total para los datos de tu organización
            </h3>
            <p className="text-[#bec7d3] text-base leading-relaxed mb-6">
              Cada ONG cuenta con una partición de datos completamente aislada a nivel de base de datos gracias a nuestro motor de middleware tenant.
            </p>
            <ul className="space-y-4">
              <li className="flex items-start gap-3">
                <span className="material-symbols-outlined text-[#00d4aa] mt-0.5">check_circle</span>
                <span className="text-sm text-[#e5e2e1]">Aislamiento estricto de base de datos por tenant</span>
              </li>
              <li className="flex items-start gap-3">
                <span className="material-symbols-outlined text-[#00d4aa] mt-0.5">check_circle</span>
                <span className="text-sm text-[#e5e2e1]">Roles diferenciados (SuperAdmin, Admin, Operator, Viewer)</span>
              </li>
              <li className="flex items-start gap-3">
                <span className="material-symbols-outlined text-[#00d4aa] mt-0.5">check_circle</span>
                <span className="text-sm text-[#e5e2e1]">Herramientas de gestión y acceso por roles</span>
              </li>
            </ul>
          </div>

          <section aria-labelledby="public-activity-heading" className="rounded-2xl border border-[#45545a] bg-[#151b1e] p-6 sm:p-8">
            <h3 id="public-activity-heading" className="font-headline text-2xl font-semibold text-white">Actividad pública</h3>
            {!stats ? (
              <p role="status" className="mt-5 text-sm leading-relaxed text-[#d3dbe3]">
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
                <div><dt className="text-sm text-[#c5d0d7]">Organizaciones</dt><dd className="mt-1 text-2xl font-semibold text-[#80d8ff]">{orgsCount}</dd></div>
                <div><dt className="text-sm text-[#c5d0d7]">Miembros</dt><dd className="mt-1 text-2xl font-semibold text-[#80d8ff]">{membersCount}</dd></div>
                <div><dt className="text-sm text-[#c5d0d7]">Misiones</dt><dd className="mt-1 text-2xl font-semibold text-[#b9f4e4]">{missionsCount}</dd></div>
                <div><dt className="text-sm text-[#c5d0d7]">Especies</dt><dd className="mt-1 text-2xl font-semibold text-[#b9f4e4]">{speciesCount}</dd></div>
                <div><dt className="text-sm text-[#c5d0d7]">Donaciones registradas</dt><dd className="mt-1 text-2xl font-semibold text-white">{donationsCount}</dd></div>
                <div><dt className="text-sm text-[#c5d0d7]">Monto registrado</dt><dd className="mt-1 text-2xl font-semibold text-white">{formatCurrency(donationsTotal)}</dd></div>
              </dl>
            )}
          </section>
        </div>
      </section>

      {/* CTA Bottom Banner */}
      <section className="py-20 bg-gradient-to-b from-[#0e0e0e] to-[#131313] relative overflow-hidden">
        <div className="max-w-4xl mx-auto px-6 text-center relative z-10">
          <h2 className="text-3xl md:text-5xl font-extrabold text-white font-headline mb-6">
            ¿Listo para llevar el impacto de tu ONG al siguiente nivel?
          </h2>
          <p className="text-base md:text-lg text-[#bec7d3] mb-8 max-w-xl mx-auto">
            Conoce las herramientas de Impacta+ y revisa si se ajustan al trabajo de tu organización.
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
            <DemoButton variant="cta" />
            <a
              href={`${appDashboardUrl}/login`}
              className="inline-flex items-center gap-3 px-8 py-4 rounded-xl bg-[#1c1b1b] border border-[#2a2a2a] text-[#e5e2e1] font-semibold text-base hover:bg-[#20201f] transition-all"
            >
              <span>Ya tengo cuenta</span>
              <span className="material-symbols-outlined">login</span>
            </a>
          </div>
        </div>
      </section>

      </main>

      {/* Footer */}
      <footer className="mt-auto border-t border-[#2a2a2a]/60 bg-[#0e0e0e] py-12 text-xs text-[#bec7d3]">
        <div className="max-w-7xl mx-auto px-6 flex flex-col md:flex-row items-center justify-between gap-6">
          <div className="flex items-center gap-2">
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
                className="inline-flex min-h-11 items-center text-white hover:text-[#00d4aa] transition-colors font-semibold"
              >
                Pingüino Seguro
              </a>
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
}
