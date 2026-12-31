import { render, screen, within } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { PublicFaq } from './PublicFaq';

const initialHtml = readFileSync(resolve(process.cwd(), 'index.html'), 'utf8');
const llmsTxt = readFileSync(resolve(process.cwd(), 'public/llms.txt'), 'utf8');
const qa = [
  ['¿Qué es Impacta+?', 'Impacta+ reúne herramientas para que organizaciones sociales y ambientales organicen su trabajo de conservación en terreno.'],
  ['¿Cómo puede participar una persona?', 'Puede apoyar una campaña, invitar a más personas o conocer el trabajo que comparten las organizaciones.'],
  ['¿Qué herramientas ofrece Impacta+ para una ONG?', 'Ofrece herramientas para organizar personas y equipos, consultar fichas de flora y fauna y organizar actividades y tareas de terreno.'],
  ['¿Qué información incluye la Biblioteca de Especies?', 'Incluye fichas de flora y fauna con descripciones e imágenes; no incluyen clasificación UICN validada.'],
  ['¿Cómo se limita el acceso a cada organización?', 'El acceso se limita a la organización asociada a la sesión y al rol de cada persona usuaria.'],
] as const;

describe('Preguntas frecuentes públicas', () => {
  it('muestra las cinco preguntas y respuestas en orden y como contenido visible', () => {
    render(<PublicFaq />);
    const section = screen.getByRole('region', { name: 'Preguntas frecuentes' });
    for (const [question, answer] of qa) {
      expect(within(section).getByRole('heading', { name: question, level: 3 })).toBeVisible();
      expect(within(section).getByText(answer)).toBeVisible();
    }
    expect(within(section).getAllByRole('heading', { level: 3 })).toHaveLength(5);
  });

  it('mantiene la portada enlazada en llms.txt con la marca correcta', () => {
    expect(llmsTxt).toContain('[Impacta+](https://impacta.pinguinoseguro.cl/)');
    expect(llmsTxt).not.toMatch(/[üÜ]/);
  });

  it('incluye literalmente las cinco respuestas en el HTML inicial', () => {
    for (const [question, answer] of qa) {
      expect(initialHtml).toContain(question);
      expect(initialHtml).toContain(answer);
    }
  });
});
