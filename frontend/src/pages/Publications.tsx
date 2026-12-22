import React from 'react';
import { BookOpenCheck, FileText, Link2, Newspaper, ShieldCheck } from 'lucide-react';
import { PageHeader } from '../components/ui/Primitives';
import { TransitionLink } from '../components/TransitionLink';

/**
 * Publicaciones: PIN-121 no encontró módulo de publicaciones en el backend.
 * community = perfiles/credenciales/roles; missions = misiones/tareas.
 * Se muestra un estado vacío honesto, sin datos ficticios ni botones inertes.
 */
export const Publications: React.FC = () => {
  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Comunidad"
        title="Publicaciones"
        description="El espacio para redactar, revisar y publicar contenido de la organización."
        accent="secondary"
      />

      <section className="panel overflow-hidden rounded-3xl" aria-labelledby="publications-empty-title">
        <div className="grid gap-0 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)]">
          <div className="flex flex-col justify-center p-6 sm:p-10">
            <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-secondary/10 text-secondary">
              <Newspaper aria-hidden="true" className="h-7 w-7" />
            </span>
            <h2 id="publications-empty-title" className="mt-5 text-balance font-headline text-2xl font-semibold text-white sm:text-3xl">
              Aún no hay publicaciones disponibles
            </h2>
            <p className="mt-3 max-w-xl text-base leading-relaxed text-on-surface-variant">
              Este módulo todavía no está conectado a una API. No mostramos borradores ni publicaciones de ejemplo porque aún no existe un lugar real donde guardarlos.
            </p>
            <p className="mt-3 max-w-xl text-sm leading-relaxed text-on-surface-variant">
              Cuando el servicio de contenidos esté disponible, aquí podrás gestionar el ciclo editorial completo de tu organización.
            </p>
            <div className="mt-7 flex flex-col gap-3 sm:flex-row">
              <TransitionLink to="/dashboard/missions" direction="forward" className="btn btn-ghost">
                Ir a Misiones
              </TransitionLink>
              <TransitionLink to="/dashboard/overview" direction="back" className="btn btn-ghost">
                Volver al panel general
              </TransitionLink>
            </div>
          </div>

          <div className="border-t border-white/8 bg-[#111111]/70 p-6 sm:p-10 lg:border-l lg:border-t-0">
            <p className="text-sm font-semibold text-primary-fixed-dim">Qué incluirá el módulo</p>
            <ul className="mt-5 space-y-4">
              <li className="flex gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/[0.05] text-primary-fixed-dim">
                  <FileText aria-hidden="true" className="h-4 w-4" />
                </span>
                <div>
                  <p className="text-sm font-medium text-white">Borradores y edición</p>
                  <p className="mt-1 text-sm leading-relaxed text-on-surface-variant">Título, resumen, contenido y estado editorial.</p>
                </div>
              </li>
              <li className="flex gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/[0.05] text-primary-fixed-dim">
                  <BookOpenCheck aria-hidden="true" className="h-4 w-4" />
                </span>
                <div>
                  <p className="text-sm font-medium text-white">Revisión y publicación</p>
                  <p className="mt-1 text-sm leading-relaxed text-on-surface-variant">Flujo de aprobación antes de hacer contenido público.</p>
                </div>
              </li>
              <li className="flex gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/[0.05] text-primary-fixed-dim">
                  <ShieldCheck aria-hidden="true" className="h-4 w-4" />
                </span>
                <div>
                  <p className="text-sm font-medium text-white">Permisos y trazabilidad</p>
                  <p className="mt-1 text-sm leading-relaxed text-on-surface-variant">Quién creó y publicó cada pieza, con fechas auditables.</p>
                </div>
              </li>
            </ul>

            <div className="mt-8 rounded-2xl border border-white/8 bg-white/[0.03] p-4">
              <p className="flex items-center gap-2 text-sm font-medium text-white">
                <Link2 aria-hidden="true" className="h-4 w-4 text-tertiary" />
                Estado técnico
              </p>
              <p className="mt-2 text-sm leading-relaxed text-on-surface-variant">
                Pendiente de contrato y endpoints de publicaciones en el backend. La sección «Comunidad» actual solo expone perfiles, credenciales y roles.
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
