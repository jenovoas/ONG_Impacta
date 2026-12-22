import { useId, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowUpRight,
  BookOpen,
  CheckCircle2,
  ExternalLink,
  FileText,
  Fish,
  Gavel,
  Globe2,
  Landmark,
  Leaf,
  RotateCcw,
  Scale,
  Search,
  ShieldCheck,
  Trees,
  Waves,
  X,
  type LucideIcon,
} from 'lucide-react';
import { Badge, EmptyState } from '../components/ui/Primitives';
import { Modal } from '../components/ui/Modal';
import {
  buscarNormas,
  CATEGORIAS_DISPONIBLES,
  FECHA_VERIFICACION,
  getEstadisticasInventario,
  NORMAS,
  ORGANISMOS_FISCALIZADORES,
  RECURSOS_OFICIALES,
  TIPOS_DISPONIBLES,
  type CategoriaTematica,
  type FiltrosNormativa,
  type NormaFloraFauna,
} from '../data/normativaFloraFauna';

const MESES_CORTOS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sept', 'oct', 'nov', 'dic'];

function fechaCorta(iso: string): string {
  const [anio, mes, dia] = iso.split('-').map(Number);
  if (!anio || !mes || !dia) return iso;
  return `${dia} ${MESES_CORTOS[mes - 1]} ${anio}`;
}

const CATEGORIA_ICONO: Record<CategoriaTematica, LucideIcon> = {
  'Caza y fauna silvestre': Leaf,
  'Clasificación de especies (RCE)': FileText,
  'Bosque nativo, xerofíticas y forestal': Trees,
  'Pesca, acuicultura y fauna marina': Fish,
  'Monumentos naturales (flora y fauna)': Landmark,
  'Biodiversidad, áreas protegidas y humedales': Waves,
  'Evaluación ambiental, fiscalización y delitos': Gavel,
  'Tratados y convenciones internacionales': Globe2,
};

const CATEGORIA_ACENTO: Record<CategoriaTematica, { barra: string; punto: string; suave: string }> = {
  'Caza y fauna silvestre': { barra: 'bg-[#ffb877]', punto: 'text-[#ffb877]', suave: 'bg-[#ffb877]/10 text-[#ffdcc0] border-[#ffb877]/25' },
  'Clasificación de especies (RCE)': { barra: 'bg-[#00d4aa]', punto: 'text-[#00d4aa]', suave: 'bg-[#00d4aa]/10 text-[#b9f4e4] border-[#00d4aa]/25' },
  'Bosque nativo, xerofíticas y forestal': { barra: 'bg-[#7ee0a3]', punto: 'text-[#7ee0a3]', suave: 'bg-[#7ee0a3]/10 text-[#d3f5df] border-[#7ee0a3]/25' },
  'Pesca, acuicultura y fauna marina': { barra: 'bg-[#00a8ff]', punto: 'text-[#80d8ff]', suave: 'bg-[#00a8ff]/10 text-[#cde5ff] border-[#00a8ff]/25' },
  'Monumentos naturales (flora y fauna)': { barra: 'bg-[#80d8ff]', punto: 'text-[#80d8ff]', suave: 'bg-[#80d8ff]/10 text-[#d7efff] border-[#80d8ff]/25' },
  'Biodiversidad, áreas protegidas y humedales': { barra: 'bg-[#6fd6ef]', punto: 'text-[#9fe8dd]', suave: 'bg-[#6fd6ef]/10 text-[#d3f6fb] border-[#6fd6ef]/25' },
  'Evaluación ambiental, fiscalización y delitos': { barra: 'bg-[#ff9f8f]', punto: 'text-[#ffb4ab]', suave: 'bg-[#ff9f8f]/10 text-[#ffdad6] border-[#ffb4ab]/25' },
  'Tratados y convenciones internacionales': { barra: 'bg-[#c7b7ff]', punto: 'text-[#d8ccff]', suave: 'bg-[#c7b7ff]/10 text-[#e9e2ff] border-[#c7b7ff]/25' },
};

function tonoVigencia(estado: NormaFloraFauna['estadoVigencia']): 'success' | 'info' | 'warning' | 'danger' {
  if (estado === 'Vigente') return 'success';
  if (estado === 'Vigente con modificaciones') return 'warning';
  return 'danger';
}

function plural(n: number, singular: string, pluralForma: string): string {
  return `${n} ${n === 1 ? singular : pluralForma}`;
}

type FichaProps = {
  norma: NormaFloraFauna;
};

function FichaNorma({ norma }: FichaProps) {
  const acento = CATEGORIA_ACENTO[norma.categoria];
  const enlaceBCN = norma.enlacesOficiales.find((enlace) => enlace.tipo === 'bcn');
  const otrosEnlaces = norma.enlacesOficiales.filter((enlace) => enlace.tipo !== 'bcn');

  return (
    <div className="space-y-7">
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone={tonoVigencia(norma.estadoVigencia)}>{norma.estadoVigencia}</Badge>
        <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${acento.suave}`}>
          <span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full ${acento.barra}`} />
          {norma.categoria}
        </span>
        <Badge tone="neutral">{norma.tipo}</Badge>
      </div>

      <p className="flex flex-wrap items-center gap-2 text-xs font-medium text-on-surface-variant">
        <ShieldCheck aria-hidden="true" className="h-4 w-4 text-secondary" />
        Verificado en BCN Ley Chile el {fechaCorta(norma.verificadoEn)}
      </p>

      <dl className="grid gap-4 rounded-2xl border border-white/10 bg-white/[0.03] p-4 sm:grid-cols-2 sm:p-5">
        <div>
          <dt className="text-xs font-semibold uppercase tracking-wide text-on-surface-variant">Promulgación</dt>
          <dd className="mt-1 text-sm text-white">{fechaCorta(norma.fechaPromulgacion)} ({norma.anioPromulgacion})</dd>
        </div>
        <div>
          <dt className="text-xs font-semibold uppercase tracking-wide text-on-surface-variant">Publicación</dt>
          <dd className="mt-1 text-sm text-white">{fechaCorta(norma.fechaPublicacion)} ({norma.anioPublicacion})</dd>
        </div>
        <div className="sm:col-span-2">
          <dt className="text-xs font-semibold uppercase tracking-wide text-on-surface-variant">Organismo emisor</dt>
          <dd className="mt-1 text-sm leading-relaxed text-white">{norma.organismoEmisor.join(' · ')}</dd>
        </div>
        <div className="sm:col-span-2">
          <dt className="text-xs font-semibold uppercase tracking-wide text-on-surface-variant">Organismos fiscalizadores</dt>
          <dd className="mt-1 text-sm leading-relaxed text-white">{norma.organismosFiscalizadores.join(' · ')}</dd>
        </div>
        <div className="sm:col-span-2">
          <dt className="text-xs font-semibold uppercase tracking-wide text-on-surface-variant">Identificador oficial BCN</dt>
          <dd className="mt-1 text-sm text-white">idNorma {norma.bcnId}</dd>
        </div>
      </dl>

      <section aria-labelledby={`ficha-protege-${norma.id}`}>
        <h3 id={`ficha-protege-${norma.id}`} className="font-headline text-base font-semibold text-white">
          Qué protege
        </h3>
        <p className="mt-2 text-sm leading-relaxed text-[#d3dbe3]">{norma.queProtege}</p>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section aria-labelledby={`ficha-obligaciones-${norma.id}`} className="rounded-2xl border border-secondary/20 bg-secondary/[0.04] p-4 sm:p-5">
          <h3 id={`ficha-obligaciones-${norma.id}`} className="flex items-center gap-2 font-headline text-base font-semibold text-white">
            <CheckCircle2 aria-hidden="true" className="h-4 w-4 text-secondary" />
            Obligaciones principales
          </h3>
          <ul className="mt-3 space-y-2.5 text-sm leading-relaxed text-[#d3dbe3]">
            {norma.obligaciones.map((item) => (
              <li key={item} className="flex gap-2.5">
                <span aria-hidden="true" className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-secondary" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby={`ficha-prohibiciones-${norma.id}`} className="rounded-2xl border border-tertiary/20 bg-tertiary/[0.04] p-4 sm:p-5">
          <h3 id={`ficha-prohibiciones-${norma.id}`} className="flex items-center gap-2 font-headline text-base font-semibold text-white">
            <AlertTriangle aria-hidden="true" className="h-4 w-4 text-tertiary" />
            Prohibiciones principales
          </h3>
          <ul className="mt-3 space-y-2.5 text-sm leading-relaxed text-[#d3dbe3]">
            {norma.prohibiciones.map((item) => (
              <li key={item} className="flex gap-2.5">
                <span aria-hidden="true" className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-tertiary" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <section aria-labelledby={`ficha-sanciones-${norma.id}`} className="rounded-2xl border border-error/25 bg-error/[0.05] p-4 sm:p-5">
        <h3 id={`ficha-sanciones-${norma.id}`} className="flex items-center gap-2 font-headline text-base font-semibold text-white">
          <Scale aria-hidden="true" className="h-4 w-4 text-error" />
          Sanciones
        </h3>
        <ul className="mt-3 space-y-2.5 text-sm leading-relaxed text-[#ffdad6]">
          {norma.sanciones.map((item) => (
            <li key={item} className="flex gap-2.5">
              <span aria-hidden="true" className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-error" />
              <span>{item}</span>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby={`ficha-vigencia-${norma.id}`}>
        <h3 id={`ficha-vigencia-${norma.id}`} className="font-headline text-base font-semibold text-white">
          Estado de vigencia
        </h3>
        <p className="mt-2 text-sm leading-relaxed text-[#d3dbe3]">{norma.estadoDetalle}</p>
      </section>

      {norma.especiesClave.length > 0 && (
        <section aria-labelledby={`ficha-especies-${norma.id}`}>
          <h3 id={`ficha-especies-${norma.id}`} className="font-headline text-base font-semibold text-white">
            Especies clave
          </h3>
          <ul className="mt-2 flex flex-wrap gap-2">
            {norma.especiesClave.map((especie) => (
              <li key={especie} className="rounded-full border border-white/12 bg-white/[0.04] px-3 py-1 text-xs text-[#d3dbe3]">
                {especie}
              </li>
            ))}
          </ul>
        </section>
      )}

      {norma.normasRelacionadas.length > 0 && (
        <section aria-labelledby={`ficha-relacionadas-${norma.id}`}>
          <h3 id={`ficha-relacionadas-${norma.id}`} className="font-headline text-base font-semibold text-white">
            Normas relacionadas
          </h3>
          <p className="mt-2 text-sm leading-relaxed text-on-surface-variant">{norma.normasRelacionadas.join(' · ')}</p>
        </section>
      )}

      {norma.camposNoConfirmados.length > 0 && (
        <div role="note" className="rounded-2xl border border-tertiary/30 bg-tertiary/[0.07] px-4 py-3.5 text-sm text-[#ffdcc0]">
          <p className="font-semibold text-white">No confirmado en fuente oficial</p>
          <p className="mt-1">{norma.camposNoConfirmados.join(' · ')}</p>
        </div>
      )}

      {norma.observaciones.length > 0 && (
        <div role="note" className="rounded-2xl border border-primary/25 bg-primary/[0.06] px-4 py-3.5 text-sm leading-relaxed text-[#cde5ff]">
          <p className="font-semibold text-white">Observaciones de verificación</p>
          {norma.observaciones.map((obs) => (
            <p key={obs} className="mt-1">{obs}</p>
          ))}
        </div>
      )}

      <section aria-labelledby={`ficha-enlaces-${norma.id}`}>
        <h3 id={`ficha-enlaces-${norma.id}`} className="font-headline text-base font-semibold text-white">
          Enlaces oficiales
        </h3>
        <ul className="mt-3 space-y-2">
          {enlaceBCN && (
            <li>
              <a
                href={enlaceBCN.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-11 w-full items-center justify-between gap-3 rounded-xl border border-primary/35 bg-primary/10 px-4 py-3 text-sm font-semibold text-white transition-colors hover:border-primary/70 hover:bg-primary/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-fixed-dim"
              >
                <span className="flex items-center gap-2">
                  <FileText aria-hidden="true" className="h-4 w-4 text-primary-fixed-dim" />
                  {enlaceBCN.etiqueta}
                </span>
                <ExternalLink aria-hidden="true" className="h-4 w-4 shrink-0 text-primary-fixed-dim" />
              </a>
            </li>
          )}
          {otrosEnlaces.map((enlace) => (
            <li key={enlace.url}>
              <a
                href={enlace.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-11 w-full items-center justify-between gap-3 rounded-xl border border-white/12 bg-white/[0.03] px-4 py-3 text-sm text-[#d3dbe3] transition-colors hover:border-secondary/40 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-fixed-dim"
              >
                <span className="truncate">{enlace.etiqueta}</span>
                <ExternalLink aria-hidden="true" className="h-4 w-4 shrink-0 text-on-surface-variant" />
              </a>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-xs leading-relaxed text-on-surface-variant">
          Fuente de verificación: {norma.fuenteVerificacion}.
        </p>
      </section>
    </div>
  );
}

export type NormativaFloraFaunaProps = {
  encabezado?: 'dashboard' | 'publico';
};

export function NormativaFloraFauna({ encabezado = 'dashboard' }: NormativaFloraFaunaProps) {
  const [filtros, setFiltros] = useState<FiltrosNormativa>({});
  const [normaSeleccionada, setNormaSeleccionada] = useState<NormaFloraFauna | null>(null);
  const searchId = useId();
  const categoriaId = useId();
  const tipoId = useId();
  const organismoId = useId();

  const estadisticas = useMemo(() => getEstadisticasInventario(), []);
  const resultados = useMemo(() => buscarNormas(NORMAS, filtros), [filtros]);
  const hayFiltros = Boolean(filtros.texto || filtros.categoria || filtros.tipo || filtros.organismo);

  const actualizarFiltro = (clave: keyof FiltrosNormativa, valor: string) => {
    setFiltros((previos) => ({ ...previos, [clave]: valor }));
  };

  const limpiarFiltros = () => setFiltros({});

  const conteosCategoria = useMemo(() => {
    const conteo = new Map<string, number>();
    for (const norma of NORMAS) {
      conteo.set(norma.categoria, (conteo.get(norma.categoria) ?? 0) + 1);
    }
    return conteo;
  }, []);

  return (
    <div className="space-y-8">
      <header className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-end">
        <div className="min-w-0">
          <p className="mb-3 flex items-center gap-2 text-sm font-semibold text-secondary">
            <BookOpen aria-hidden="true" className="h-4 w-4" />
            Conservación · Inventario legal
          </p>
          <h1 className="text-balance font-headline text-3xl font-semibold tracking-tight text-white sm:text-4xl lg:text-5xl">
            Normativa flora y fauna
          </h1>
          <p className="mt-4 max-w-2xl text-base leading-relaxed text-on-surface-variant sm:text-lg">
            Leyes, decretos y tratados verificados en BCN Ley Chile para proteger la flora, la fauna, el bosque
            nativo y los ecosistemas de Chile. Cada ficha cita obligaciones, prohibiciones y sanciones con su
            enlace oficial.
          </p>
        </div>

        <aside
          aria-label="Resumen de verificación del inventario"
          className="relative overflow-hidden rounded-2xl border border-secondary/25 bg-secondary/[0.06] p-5"
        >
          <div aria-hidden="true" className="absolute -right-10 -top-10 h-32 w-32 rounded-full bg-secondary/10 blur-2xl" />
          <div className="relative flex items-start gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-secondary/30 bg-secondary/15 text-secondary">
              <ShieldCheck aria-hidden="true" className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <p className="font-headline text-base font-semibold text-white">Fuente oficial verificada</p>
              <p className="mt-1 text-sm text-[#b9f4e4]">BCN Ley Chile · {fechaCorta(FECHA_VERIFICACION)}</p>
            </div>
          </div>
          <dl className="relative mt-4 grid grid-cols-3 gap-3 border-t border-white/10 pt-4">
            <div>
              <dt className="text-[11px] font-semibold uppercase tracking-wide text-on-surface-variant">Normas</dt>
              <dd className="mt-1 font-headline text-2xl font-semibold text-white">{estadisticas.total}</dd>
            </div>
            <div>
              <dt className="text-[11px] font-semibold uppercase tracking-wide text-on-surface-variant">Verificadas</dt>
              <dd className="mt-1 font-headline text-2xl font-semibold text-secondary">{estadisticas.verificadasEnBCN}</dd>
            </div>
            <div>
              <dt className="text-[11px] font-semibold uppercase tracking-wide text-on-surface-variant">Ejes</dt>
              <dd className="mt-1 font-headline text-2xl font-semibold text-primary-fixed-dim">{estadisticas.categorias}</dd>
            </div>
          </dl>
        </aside>
      </header>

      <section
        aria-label="Explorador del inventario normativo"
        className="rounded-3xl border border-white/10 bg-[#171716]/85 p-4 shadow-[0_24px_70px_-40px_rgba(0,0,0,0.95)] sm:p-6"
      >
        <div className="grid gap-4">
          <div>
            <label htmlFor={searchId} className="mb-2 block text-sm font-medium text-on-surface">
              Buscar por norma, número o especie
            </label>
            <div className="relative">
              <Search aria-hidden="true" className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-[#95ccff]" />
              <input
                id={searchId}
                type="search"
                value={filtros.texto ?? ''}
                onChange={(event) => actualizarFiltro('texto', event.target.value)}
                placeholder="Ej.: 19.473, bosque nativo, araucaria, humedal…"
                className="field min-h-12 pl-12 pr-14"
                autoComplete="off"
              />
              {filtros.texto ? (
                <button
                  type="button"
                  onClick={() => actualizarFiltro('texto', '')}
                  aria-label="Limpiar búsqueda"
                  className="absolute right-1 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-xl text-on-surface-variant transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-fixed-dim"
                >
                  <X aria-hidden="true" className="h-5 w-5" />
                </button>
              ) : null}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:hidden">
              <label htmlFor={categoriaId} className="mb-2 block text-sm font-medium text-on-surface">
                Categoría temática
              </label>
              <select
                id={categoriaId}
                value={filtros.categoria ?? ''}
                onChange={(event) => actualizarFiltro('categoria', event.target.value)}
                className="field min-h-11"
              >
                <option value="">Todas las categorías</option>
                {CATEGORIAS_DISPONIBLES.map((categoria) => (
                  <option key={categoria} value={categoria} className="bg-surface">
                    {categoria} ({conteosCategoria.get(categoria) ?? 0})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor={tipoId} className="mb-2 block text-sm font-medium text-on-surface">
                Tipo de norma
              </label>
              <select
                id={tipoId}
                value={filtros.tipo ?? ''}
                onChange={(event) => actualizarFiltro('tipo', event.target.value)}
                className="field min-h-11"
              >
                <option value="">Todos los tipos</option>
                {TIPOS_DISPONIBLES.map((tipo) => (
                  <option key={tipo} value={tipo} className="bg-surface">
                    {tipo}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor={organismoId} className="mb-2 block text-sm font-medium text-on-surface">
                Organismo fiscalizador
              </label>
              <select
                id={organismoId}
                value={filtros.organismo ?? ''}
                onChange={(event) => actualizarFiltro('organismo', event.target.value)}
                className="field min-h-11"
              >
                <option value="">Todos los organismos</option>
                {ORGANISMOS_FISCALIZADORES.map((organismo) => (
                  <option key={organismo} value={organismo} className="bg-surface">
                    {organismo}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="hidden sm:block">
            <p className="mb-2 text-sm font-medium text-on-surface">Categoría temática</p>
            <div className="grid grid-cols-2 gap-2 lg:grid-cols-4" role="group" aria-label="Filtrar por categoría temática">
              <button
                type="button"
                aria-pressed={!filtros.categoria}
                onClick={() => actualizarFiltro('categoria', '')}
                className={`flex min-h-12 items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-fixed-dim ${
                  !filtros.categoria
                    ? 'border-primary/60 bg-primary/15 text-white'
                    : 'border-white/10 bg-white/[0.03] text-[#c6ced8] hover:border-white/25 hover:text-white'
                }`}
              >
                <span>Todas</span>
                <span className="text-xs tabular-nums text-on-surface-variant">{NORMAS.length}</span>
              </button>
              {CATEGORIAS_DISPONIBLES.map((categoria) => {
                const Icono = CATEGORIA_ICONO[categoria];
                const acento = CATEGORIA_ACENTO[categoria];
                const activa = filtros.categoria === categoria;
                return (
                  <button
                    key={categoria}
                    type="button"
                    aria-pressed={activa}
                    onClick={() => actualizarFiltro('categoria', activa ? '' : categoria)}
                    className={`flex min-h-12 items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left text-xs font-semibold leading-snug transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-fixed-dim ${
                      activa
                        ? `border-white/30 bg-white/[0.08] text-white`
                        : 'border-white/10 bg-white/[0.03] text-[#c6ced8] hover:border-white/25 hover:text-white'
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <Icono aria-hidden="true" className={`h-4 w-4 shrink-0 ${acento.punto}`} />
                      <span>{categoria}</span>
                    </span>
                    <span className="shrink-0 text-xs tabular-nums text-on-surface-variant">
                      {conteosCategoria.get(categoria) ?? 0}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4">
          <p role="status" aria-live="polite" className="text-sm text-on-surface-variant">
            Mostrando <strong className="font-semibold text-white">{resultados.length}</strong> de {plural(NORMAS.length, 'norma', 'normas')}
            {filtros.categoria ? ` · ${filtros.categoria}` : ''}
            {filtros.tipo ? ` · ${filtros.tipo}` : ''}
            {filtros.organismo ? ` · ${filtros.organismo}` : ''}
          </p>
          {hayFiltros && (
            <button type="button" onClick={limpiarFiltros} className="btn btn-ghost min-h-11 px-3">
              <RotateCcw aria-hidden="true" className="h-4 w-4" />
              Limpiar filtros
            </button>
          )}
        </div>
      </section>

      {resultados.length === 0 ? (
        <EmptyState
          icon={Search}
          title="Sin resultados para esta búsqueda"
          description="Prueba con el número de la norma, una materia o una especie; o limpia los filtros para volver al inventario completo."
          tone="primary"
        >
          <button type="button" onClick={limpiarFiltros} className="btn btn-primary">
            <RotateCcw aria-hidden="true" className="h-4 w-4" />
            Ver las {NORMAS.length} normas
          </button>
        </EmptyState>
      ) : (
        <section aria-label="Resultados del inventario normativo" className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
          {resultados.map((norma) => {
            const acento = CATEGORIA_ACENTO[norma.categoria];
            const Icono = CATEGORIA_ICONO[norma.categoria];
            return (
              <article
                key={norma.id}
                className="group relative flex min-w-0 flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#171716]/85 p-5 pl-6 transition-colors hover:border-primary/40 focus-within:border-primary/40"
              >
                <span aria-hidden="true" className={`absolute inset-y-0 left-0 w-1.5 ${acento.barra}`} />
                <div className="flex flex-wrap items-center gap-2">
                  <span className={`inline-flex items-center gap-1.5 text-xs font-semibold ${acento.punto}`}>
                    <Icono aria-hidden="true" className="h-3.5 w-3.5" />
                    {norma.categoria}
                  </span>
                  <span aria-hidden="true" className="text-white/20">·</span>
                  <span className="text-xs text-on-surface-variant">{norma.tipo}</span>
                  <span aria-hidden="true" className="text-white/20">·</span>
                  <span className="text-xs text-on-surface-variant">{norma.anioPublicacion}</span>
                </div>

                <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between sm:gap-3">
                  <h2 className="text-balance font-headline text-xl font-semibold leading-tight text-white">
                    {norma.numero}
                  </h2>
                  <Badge tone={tonoVigencia(norma.estadoVigencia)} className="w-fit shrink-0">
                    {norma.estadoVigencia}
                  </Badge>
                </div>

                <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-on-surface-variant">{norma.tituloOficial}</p>
                <p className="mt-3 line-clamp-3 flex-1 text-sm leading-relaxed text-[#d3dbe3]">{norma.queProtege}</p>

                <div className="mt-4 flex flex-wrap items-center gap-2">
                  {norma.especiesClave.slice(0, 2).map((especie) => (
                    <span key={especie} className="rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[11px] text-[#c6ced8]">
                      {especie}
                    </span>
                  ))}
                  {norma.especiesClave.length > 2 && (
                    <span className="text-[11px] text-on-surface-variant">+{norma.especiesClave.length - 2} especies</span>
                  )}
                </div>

                <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-white/8 pt-4">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#9fe8dd]">
                    <ShieldCheck aria-hidden="true" className="h-3.5 w-3.5 text-secondary" />
                    Verificado en BCN · {fechaCorta(norma.verificadoEn)}
                  </span>
                  <button
                    type="button"
                    onClick={() => setNormaSeleccionada(norma)}
                    className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-white/12 bg-white/[0.04] px-3.5 text-sm font-semibold text-white transition-colors hover:border-primary/60 hover:bg-primary/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-fixed-dim"
                  >
                    Ver ficha completa
                    <ArrowUpRight aria-hidden="true" className="h-4 w-4" />
                  </button>
                </div>
              </article>
            );
          })}
        </section>
      )}

      <section aria-labelledby="recursos-oficiales" className="rounded-3xl border border-white/10 bg-[#171716]/70 p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 id="recursos-oficiales" className="font-headline text-lg font-semibold text-white">
              Portales oficiales de consulta
            </h2>
            <p className="mt-1 text-sm text-on-surface-variant">
              Fuentes institucionales para revisar la nómina RCE vigente, antecedentes y fiscalización.
            </p>
          </div>
          {encabezado === 'dashboard' && (
            <Link to="/dashboard/species" className="btn btn-ghost min-h-11 px-3">
              <Leaf aria-hidden="true" className="h-4 w-4" />
              Volver a Especies
            </Link>
          )}
        </div>
        <ul className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {RECURSOS_OFICIALES.map((recurso) => (
            <li key={recurso.url}>
              <a
                href={recurso.url}
                target="_blank"
                rel="noopener noreferrer"
                className="flex min-h-11 items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2.5 text-sm font-medium text-[#d3dbe3] transition-colors hover:border-secondary/40 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-fixed-dim"
                title={recurso.descripcion}
              >
                <span className="min-w-0 truncate">{recurso.nombre}</span>
                <ExternalLink aria-hidden="true" className="h-4 w-4 shrink-0 text-on-surface-variant" />
              </a>
            </li>
          ))}
        </ul>
        <p className="mt-4 text-xs leading-relaxed text-on-surface-variant">
          Inventario sincronizado con la documentación metodológica del proyecto. Cada ficha conserva su enlace
          oficial BCN Ley Chile y su fecha de verificación. Verificación: {fechaCorta(FECHA_VERIFICACION)}.
        </p>
      </section>

      <Modal
        open={Boolean(normaSeleccionada)}
        onClose={() => setNormaSeleccionada(null)}
        title={normaSeleccionada?.numero ?? ''}
        description={normaSeleccionada?.tituloOficial}
        size="lg"
      >
        {normaSeleccionada && <FichaNorma norma={normaSeleccionada} />}
      </Modal>
    </div>
  );
}

export function NormativaPublicPage() {
  return (
    <div className="relative min-h-screen overflow-x-clip bg-[#0c0c0c] text-[#e5e2e1]">
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
        <div className="absolute -top-48 left-1/4 h-[28rem] w-[28rem] rounded-full bg-primary/[0.07] blur-[120px]" />
        <div className="absolute -right-40 top-1/3 h-[24rem] w-[24rem] rounded-full bg-secondary/[0.06] blur-[130px]" />
        <div className="absolute inset-0 bg-[linear-gradient(rgba(255,255,255,0.018)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.018)_1px,transparent_1px)] bg-[size:4rem_4rem] [mask-image:linear-gradient(to_bottom,black,transparent_75%)]" />
      </div>

      <header className="sticky top-0 z-40 border-b border-white/10 bg-[#07131b]/90 backdrop-blur-md">
        <div className="mx-auto flex min-h-16 w-full max-w-7xl items-center justify-between gap-3 px-4 py-2 sm:px-6">
          <Link
            to="/"
            className="inline-flex min-h-11 items-center gap-2 rounded-lg text-lg font-black uppercase italic tracking-tight text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-fixed-dim sm:text-xl"
          >
            Impacta<span className="text-secondary">+</span>
            <span className="hidden text-[10px] font-semibold not-italic tracking-[0.16em] text-[#bec7d3] sm:inline">
              NORMATIVA
            </span>
          </Link>
          <nav aria-label="Navegación pública de normativa" className="flex shrink-0 items-center gap-2">
            <Link
              to="/"
              className="inline-flex min-h-11 items-center rounded-xl px-3 text-sm font-medium text-[#d3dbe3] transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-fixed-dim"
            >
              Inicio
            </Link>
            <Link to="/login" className="btn btn-primary min-h-11 px-4 text-sm">
              Ingresar
            </Link>
          </nav>
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl px-4 py-8 sm:px-6 lg:py-12">
        <NormativaFloraFauna encabezado="publico" />
      </main>
    </div>
  );
}

export default NormativaFloraFauna;
