import DemoButton from "@/components/DemoButton";
import { PAYMENTS_DISABLED_MESSAGE, PAYMENTS_ENABLED } from "@/lib/payments";

const appUrl = "https://impacta.pinguinoseguro.cl";

const modules = [
  {
    title: "Campañas y donaciones",
    description: PAYMENTS_ENABLED
      ? "Consulta campañas y donaciones registradas para tu organización."
      : `Consulta campañas y donaciones registradas para tu organización. ${PAYMENTS_DISABLED_MESSAGE}`,
  },
  {
    title: "Miembros",
    description: "Consulta y registra miembros y voluntarios de tu organización.",
  },
  {
    title: "Especies",
    description: "Consulta y administra fichas de especies registradas por tu organización.",
  },
  {
    title: "Misiones",
    description: "Organiza misiones y actualiza el avance de sus tareas.",
  },
];

export default function LandingPage() {
  return (
    <main className="min-h-screen bg-[#0e0e0e] text-[#e5e2e1]">
      <header className="border-b border-white/10">
        <div className="mx-auto flex min-h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <a href="#inicio" className="text-xl font-bold text-white">Impacta<span className="text-[#00d4aa]">+</span></a>
          <nav aria-label="Navegación principal" className="hidden items-center gap-6 text-sm text-[#d0d5db] sm:flex">
            <a className="rounded py-2 hover:text-white focus-visible:outline-2 focus-visible:outline-[#00a8ff]" href="#modulos">Módulos disponibles</a>
            <a className="rounded py-2 hover:text-white focus-visible:outline-2 focus-visible:outline-[#00a8ff]" href="#alcance">Alcance actual</a>
          </nav>
          <a className="inline-flex min-h-11 items-center rounded-xl bg-[#00d4aa] px-4 font-semibold text-[#092b25] hover:bg-[#49e6c4] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white" href={`${appUrl}/login`}>Ingresar</a>
        </div>
      </header>

      <section id="inicio" className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-24">
        <p className="text-sm font-semibold text-[#6be3c5]">Herramientas de gestión para organizaciones</p>
        <h1 className="mt-4 max-w-3xl text-4xl font-bold leading-tight text-white sm:text-6xl">Un espacio para organizar el trabajo de tu organización</h1>
        <p className="mt-6 max-w-2xl text-lg leading-relaxed text-[#d0d5db]">Impacta+ reúne información de campañas, donaciones, miembros, especies y misiones en un panel privado asociado a cada organización.</p>
        <div className="mt-8 flex flex-col gap-3 sm:flex-row">
          <a className="inline-flex min-h-12 items-center justify-center rounded-xl bg-[#00d4aa] px-5 font-semibold text-[#092b25] hover:bg-[#49e6c4] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white" href={`${appUrl}/login`}>Ingresar a Impacta+</a>
          <DemoButton variant="hero" />
        </div>
        <p className="mt-4 max-w-2xl text-sm leading-relaxed text-[#b9c0c8]">Las funciones disponibles dependen del rol de tu cuenta. El equipo administrador de tu organización puede orientarte sobre el acceso.</p>
      </section>

      <section id="modulos" className="border-y border-white/10 bg-[#151515]">
        <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-20">
          <h2 className="text-2xl font-bold text-white sm:text-3xl">Módulos disponibles</h2>
          <div className="mt-8 grid gap-4 sm:grid-cols-2">
            {modules.map((module) => (
              <article key={module.title} className="rounded-2xl border border-white/10 bg-[#1c1b1b] p-5 sm:p-6">
                <h3 className="text-lg font-semibold text-white">{module.title}</h3>
                <p className="mt-3 leading-relaxed text-[#d0d5db]">{module.description}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section id="alcance" className="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-20">
        <h2 className="text-2xl font-bold text-white sm:text-3xl">Alcance actual</h2>
        <p className="mt-4 max-w-3xl leading-relaxed text-[#d0d5db]">El aislamiento por organización se aplica en las solicitudes de la API autenticadas. Las donaciones en línea, la gestión de suscripciones, informes exportables, mapas de misiones y clasificación UICN están fuera del alcance habilitado actualmente.</p>
        <p className="mt-4 max-w-3xl leading-relaxed text-[#d0d5db]">Esta aplicación Next.js es una referencia visual. La dirección pública de acceso y el panel operativo están en la aplicación Vite de producción.</p>
      </section>

      <footer className="border-t border-white/10 px-4 py-6 text-center text-sm text-[#b9c0c8]">Impacta+ · Aplicación Next.js de referencia</footer>
    </main>
  );
}
