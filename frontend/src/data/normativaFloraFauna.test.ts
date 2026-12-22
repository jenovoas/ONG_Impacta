import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  buscarNormas,
  CATEGORIAS_DISPONIBLES,
  CATEGORIAS_TEMATICAS,
  FECHA_VERIFICACION,
  getEstadisticasInventario,
  NORMAS,
  ORGANISMOS_FISCALIZADORES,
  TIPOS_DISPONIBLES,
} from './normativaFloraFauna';

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const BCN_URL = /^https:\/\/www\.bcn\.cl\/leychile\/navegar\?idNorma=(\d+)$/;

describe('inventario normativo de flora y fauna', () => {
  it('contiene las 40 normas verificadas sin identificadores duplicados', () => {
    expect(NORMAS).toHaveLength(40);
    expect(new Set(NORMAS.map((norma) => norma.id)).size).toBe(NORMAS.length);
    expect(new Set(NORMAS.map((norma) => norma.bcnId)).size).toBe(NORMAS.length);
    expect(FECHA_VERIFICACION).toBe('2026-12-22');
  });

  it('todas las normas tienen los campos obligatorios completos y verificados', () => {
    for (const norma of NORMAS) {
      expect(norma.numero, norma.id).toMatch(/(?:Ley|Decreto(?: Supremo| Ley| Exento)) N°/);
      expect(norma.tipo, norma.id).toBeTruthy();
      expect(norma.tituloOficial.length, norma.id).toBeGreaterThan(10);
      expect(norma.fechaPromulgacion, norma.id).toMatch(ISO_DATE);
      expect(norma.fechaPublicacion, norma.id).toMatch(ISO_DATE);
      expect(norma.anioPromulgacion, norma.id).toBe(Number(norma.fechaPromulgacion.slice(0, 4)));
      expect(norma.anioPublicacion, norma.id).toBe(Number(norma.fechaPublicacion.slice(0, 4)));
      expect(norma.organismoEmisor.length, norma.id).toBeGreaterThan(0);
      expect(norma.organismosFiscalizadores.length, norma.id).toBeGreaterThan(0);
      expect(CATEGORIAS_TEMATICAS, norma.id).toContain(norma.categoria);
      expect(norma.queProtege.length, norma.id).toBeGreaterThan(40);
      expect(norma.obligaciones.length, norma.id).toBeGreaterThan(0);
      expect(norma.prohibiciones.length, norma.id).toBeGreaterThan(0);
      expect(norma.sanciones.length, norma.id).toBeGreaterThan(0);
      expect(norma.estadoVigencia, norma.id).toMatch(/Vigente|Derogada/);
      expect(norma.estadoDetalle.length, norma.id).toBeGreaterThan(10);
      expect(norma.bcnId, norma.id).toBeGreaterThan(0);
      expect(norma.verificadoEn, norma.id).toBe(FECHA_VERIFICACION);
      expect(norma.fuenteVerificacion, norma.id).toContain('BCN');
      expect(Array.isArray(norma.camposNoConfirmados), norma.id).toBe(true);
    }
  });

  it('cada norma incluye un enlace oficial BCN Ley Chile que coincide con su idNorma', () => {
    for (const norma of NORMAS) {
      const bcn = norma.enlacesOficiales.find((enlace) => enlace.tipo === 'bcn');
      expect(bcn, norma.id).toBeDefined();
      const match = bcn?.url.match(BCN_URL);
      expect(match, norma.id).not.toBeNull();
      expect(Number(match?.[1]), norma.id).toBe(norma.bcnId);
      for (const enlace of norma.enlacesOficiales) {
        expect(enlace.url, norma.id).toMatch(/^https:\/\//);
        expect(enlace.etiqueta.length, norma.id).toBeGreaterThan(3);
      }
    }
  });

  it('cubre las ocho categorías temáticas y las normas exigidas', () => {
    expect(CATEGORIAS_DISPONIBLES).toHaveLength(8);
    expect(getEstadisticasInventario()).toEqual({
      total: 40,
      verificadasEnBCN: 40,
      categorias: 8,
      vigentes: 39,
    });

    const numeros = new Set(NORMAS.map((norma) => norma.numero));
    const exigidas = [
      'Ley N° 19.473',
      'Decreto Supremo N° 5 de 1998',
      'Decreto Supremo N° 29 de 2011',
      'Ley N° 20.283',
      'Decreto Supremo N° 93 de 2008',
      'Decreto Supremo N° 95 de 2008',
      'Decreto Supremo N° 82 de 2010',
      'Decreto Supremo N° 4.363 de 1931',
      'Decreto Ley N° 701 de 1974',
      'Decreto Supremo N° 68 de 2009',
      'Decreto Supremo N° 430 de 1991',
      'Ley N° 20.293',
      'Decreto Exento N° 225 de 1995',
      'Decreto Supremo N° 179 de 2008',
      'Decreto Supremo N° 43 de 1990',
      'Decreto Supremo N° 490 de 1976',
      'Decreto Supremo N° 13 de 1995',
      'Decreto Supremo N° 2 de 2006',
      'Decreto Supremo N° 230 de 2008',
      'Ley N° 21.600',
      'Ley N° 21.202',
      'Decreto Supremo N° 15 de 2020',
      'Ley N° 17.288',
      'Ley N° 18.362',
      'Ley N° 19.300',
      'Decreto Supremo N° 40 de 2012',
      'Ley N° 20.417',
      'Ley N° 21.595',
      'Ley N° 20.962',
      'Decreto Ley N° 873 de 1975',
      'Decreto Supremo N° 141 de 1975',
      'Decreto Supremo N° 1.963 de 1994',
      'Decreto Supremo N° 771 de 1981',
      'Decreto Supremo N° 531 de 1967',
      'Decreto Supremo N° 868 de 1981',
      'Decreto Supremo N° 209 de 2022',
    ];
    for (const numero of exigidas) {
      expect(numeros.has(numero), numero).toBe(true);
    }
  });

  it('busca por número, materia y especie sin distinguir tildes ni mayúsculas', () => {
    expect(buscarNormas(NORMAS, { texto: 'araucaria' }).map((n) => n.numero)).toContain(
      'Decreto Supremo N° 43 de 1990',
    );
    expect(buscarNormas(NORMAS, { texto: '19.473' }).map((n) => n.numero)).toContain('Ley N° 19.473');
    expect(buscarNormas(NORMAS, { texto: 'HUMEDALES' }).map((n) => n.numero)).toContain('Ley N° 21.202');
    expect(buscarNormas(NORMAS, { texto: 'queule' }).map((n) => n.numero)).toContain(
      'Decreto Supremo N° 13 de 1995',
    );
    expect(
      buscarNormas(NORMAS, { categoria: 'Pesca, acuicultura y fauna marina' }).every(
        (n) => n.categoria === 'Pesca, acuicultura y fauna marina',
      ),
    ).toBe(true);
    expect(buscarNormas(NORMAS, { tipo: 'Decreto Ley' }).map((n) => n.numero)).toEqual(
      expect.arrayContaining(['Decreto Ley N° 701 de 1974', 'Decreto Ley N° 873 de 1975']),
    );
    expect(
      buscarNormas(NORMAS, { organismo: 'Consejo de Monumentos Nacionales (CMN)' }).map((n) => n.numero),
    ).toEqual(expect.arrayContaining(['Decreto Supremo N° 43 de 1990', 'Decreto Supremo N° 13 de 1995']));
  });

  it('expone tipos y organismos fiscalizadores únicos para los filtros', () => {
    expect(TIPOS_DISPONIBLES).toEqual(['Ley', 'Decreto Ley', 'Decreto Supremo', 'Decreto Exento']);
    expect(new Set(ORGANISMOS_FISCALIZADORES).size).toBe(ORGANISMOS_FISCALIZADORES.length);
    expect(ORGANISMOS_FISCALIZADORES).toEqual(
      expect.arrayContaining([
        'Servicio Agrícola y Ganadero (SAG)',
        'Corporación Nacional Forestal (CONAF)',
        'Servicio Nacional de Pesca y Acuicultura (Sernapesca)',
        'Superintendencia del Medio Ambiente (SMA)',
      ]),
    );
  });

  it('mantiene sincronizada la documentación docs/NORMATIVA_LEGAL_FLORA_FAUNA_CHILE.md', () => {
    const doc = readFileSync(resolve(process.cwd(), '../docs/NORMATIVA_LEGAL_FLORA_FAUNA_CHILE.md'), 'utf8');
    expect(doc).toContain('Total de normas incluidas:** 40');
    expect(doc).toContain('Verificadas directamente en BCN Ley Chile:** 40 de 40');
    for (const norma of NORMAS) {
      expect(doc, norma.id).toContain(norma.numero);
      expect(doc, norma.id).toContain(`https://www.bcn.cl/leychile/navegar?idNorma=${norma.bcnId}`);
    }
  });
});
