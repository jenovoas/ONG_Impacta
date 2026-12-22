import normasRaw from './normativaFloraFauna.json';

/** Categorías temáticas del inventario legal de flora y fauna. */
export const CATEGORIAS_TEMATICAS = [
  'Caza y fauna silvestre',
  'Clasificación de especies (RCE)',
  'Bosque nativo, xerofíticas y forestal',
  'Pesca, acuicultura y fauna marina',
  'Monumentos naturales (flora y fauna)',
  'Biodiversidad, áreas protegidas y humedales',
  'Evaluación ambiental, fiscalización y delitos',
  'Tratados y convenciones internacionales',
] as const;

export type CategoriaTematica = (typeof CATEGORIAS_TEMATICAS)[number];

export const TIPOS_NORMA = ['Ley', 'Decreto Ley', 'Decreto Supremo', 'Decreto Exento'] as const;
export type TipoNorma = (typeof TIPOS_NORMA)[number];

export const ESTADOS_VIGENCIA = ['Vigente', 'Vigente con modificaciones', 'Derogada'] as const;
export type EstadoVigencia = (typeof ESTADOS_VIGENCIA)[number];

export type EnlaceOficial = {
  etiqueta: string;
  url: string;
  tipo: 'bcn' | 'institucional';
};

export type NormaFloraFauna = {
  id: string;
  numero: string;
  tipo: TipoNorma;
  numeroNorma: string;
  tituloOficial: string;
  anioPromulgacion: number;
  anioPublicacion: number;
  fechaPromulgacion: string;
  fechaPublicacion: string;
  organismoEmisor: string[];
  organismosFiscalizadores: string[];
  categoria: CategoriaTematica;
  queProtege: string;
  obligaciones: string[];
  prohibiciones: string[];
  sanciones: string[];
  estadoVigencia: EstadoVigencia;
  estadoDetalle: string;
  bcnId: number;
  enlacesOficiales: EnlaceOficial[];
  especiesClave: string[];
  normasRelacionadas: string[];
  verificadoEn: string;
  fuenteVerificacion: string;
  camposNoConfirmados: string[];
  observaciones: string[];
};

export const FECHA_VERIFICACION = '2026-12-22';

export const FUENTE_VERIFICACION =
  'Biblioteca del Congreso Nacional (BCN) — Ley Chile (fichas y textos oficiales consultados el 22-12-2026)';

/** Inventario verificado en BCN Ley Chile. Cada registro conserva sus enlaces oficiales. */
export const NORMAS: NormaFloraFauna[] = normasRaw as NormaFloraFauna[];

export type RecursoOficial = {
  nombre: string;
  descripcion: string;
  url: string;
};

/** Portales oficiales de consulta y seguimiento (fuera del catálogo normativo). */
export const RECURSOS_OFICIALES: RecursoOficial[] = [
  {
    nombre: 'Clasificación de Especies (RCE)',
    descripcion: 'Nómina oficial vigente de decretos que clasifican especies silvestres según su estado de conservación.',
    url: 'https://clasificacionespecies.mma.gob.cl/',
  },
  {
    nombre: 'BCN Ley Chile',
    descripcion: 'Biblioteca del Congreso Nacional: texto oficial, versiones y modificaciones de cada norma.',
    url: 'https://www.bcn.cl/leychile',
  },
  {
    nombre: 'Servicio Agrícola y Ganadero (SAG)',
    descripcion: 'Fiscalización de caza, fauna silvestre y aplicación de la Convención CITES.',
    url: 'https://www.sag.gob.cl/',
  },
  {
    nombre: 'Corporación Nacional Forestal (CONAF)',
    descripcion: 'Planes de manejo, bosque nativo, formaciones xerofíticas y Monumentos Naturales forestales.',
    url: 'https://www.conaf.cl/',
  },
  {
    nombre: 'Servicio Nacional de Pesca y Acuicultura (Sernapesca)',
    descripcion: 'Fiscalización pesquera y protección de mamíferos, reptiles y aves hidrobiológicas.',
    url: 'https://www.sernapesca.cl/',
  },
  {
    nombre: 'Servicio de Evaluación Ambiental (SEA)',
    descripcion: 'Sistema de Evaluación de Impacto Ambiental (SEIA).',
    url: 'https://www.sea.gob.cl/',
  },
  {
    nombre: 'Superintendencia del Medio Ambiente (SMA)',
    descripcion: 'Fiscalización y sanción ambiental; seguimiento de Resoluciones de Calificación Ambiental.',
    url: 'https://www.sma.gob.cl/',
  },
  {
    nombre: 'Consejo de Monumentos Nacionales (CMN)',
    descripcion: 'Monumentos Nacionales y Santuarios de la Naturaleza.',
    url: 'https://www.monumentos.gob.cl/',
  },
];

/** Normaliza texto para búsquedas sin distinguir mayúsculas ni tildes. */
export function normalizarTexto(valor: string): string {
  return valor
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export type FiltrosNormativa = {
  texto?: string;
  categoria?: string;
  tipo?: string;
  organismo?: string;
};

export const ORGANISMOS_FISCALIZADORES: string[] = Array.from(
  new Set(NORMAS.flatMap((norma) => norma.organismosFiscalizadores)),
).sort((a, b) => a.localeCompare(b, 'es'));

export const TIPOS_DISPONIBLES: TipoNorma[] = TIPOS_NORMA.filter((tipo) =>
  NORMAS.some((norma) => norma.tipo === tipo),
);

export const CATEGORIAS_DISPONIBLES: CategoriaTematica[] = CATEGORIAS_TEMATICAS.filter((categoria) =>
  NORMAS.some((norma) => norma.categoria === categoria),
);

function textoBuscable(norma: NormaFloraFauna): string {
  return normalizarTexto(
    [
      norma.numero,
      norma.numeroNorma,
      norma.tipo,
      norma.tituloOficial,
      norma.queProtege,
      norma.categoria,
      ...norma.obligaciones,
      ...norma.prohibiciones,
      ...norma.sanciones,
      ...norma.especiesClave,
      ...norma.normasRelacionadas,
      ...norma.organismoEmisor,
      ...norma.organismosFiscalizadores,
      norma.estadoVigencia,
      norma.estadoDetalle,
    ].join(' '),
  );
}

/** Filtra por texto (norma, número, materia o especie), categoría, tipo y organismo fiscalizador. */
export function buscarNormas(
  normas: readonly NormaFloraFauna[],
  filtros: FiltrosNormativa = {},
): NormaFloraFauna[] {
  const consulta = normalizarTexto(filtros.texto ?? '');
  const organismo = filtros.organismo ?? '';
  const categoria = filtros.categoria ?? '';
  const tipo = filtros.tipo ?? '';

  return normas.filter((norma) => {
    if (categoria && norma.categoria !== categoria) return false;
    if (tipo && norma.tipo !== tipo) return false;
    if (organismo && !norma.organismosFiscalizadores.includes(organismo)) return false;
    if (consulta && !textoBuscable(norma).includes(consulta)) return false;
    return true;
  });
}

export function getNormaById(id: string): NormaFloraFauna | undefined {
  return NORMAS.find((norma) => norma.id === id);
}

export function getEnlaceBCN(norma: NormaFloraFauna): EnlaceOficial | undefined {
  return norma.enlacesOficiales.find((enlace) => enlace.tipo === 'bcn');
}

export function getEstadisticasInventario(normas: readonly NormaFloraFauna[] = NORMAS) {
  const verificadasEnBCN = normas.filter((norma) =>
    norma.enlacesOficiales.some(
      (enlace) => enlace.tipo === 'bcn' && /^https:\/\/www\.bcn\.cl\/leychile\/navegar\?idNorma=\d+$/.test(enlace.url),
    ),
  ).length;

  return {
    total: normas.length,
    verificadasEnBCN,
    categorias: new Set(normas.map((norma) => norma.categoria)).size,
    vigentes: normas.filter((norma) => norma.estadoVigencia !== 'Derogada').length,
  };
}
