import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { NormativaFloraFauna } from './NormativaFloraFauna';

function renderPage() {
  return render(
    <MemoryRouter>
      <NormativaFloraFauna />
    </MemoryRouter>,
  );
}

describe('NormativaFloraFauna', () => {
  it('muestra el encabezado, el total verificado y la búsqueda accesible', () => {
    renderPage();
    expect(screen.getByRole('heading', { level: 1, name: 'Normativa flora y fauna' })).toBeInTheDocument();
    expect(screen.getByLabelText('Buscar por norma, número o especie')).toBeInTheDocument();
    expect(screen.getByLabelText('Tipo de norma')).toBeInTheDocument();
    expect(screen.getByLabelText('Organismo fiscalizador')).toBeInTheDocument();
    expect(screen.getByText('Fuente oficial verificada')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Mostrando 40 de 40 normas');
  });

  it('filtra por texto, por tipo y por organismo fiscalizador', () => {
    renderPage();
    const search = screen.getByLabelText('Buscar por norma, número o especie');

    fireEvent.change(search, { target: { value: 'araucaria' } });
    expect(screen.getByRole('status')).toHaveTextContent('Mostrando 1 de 40 normas');
    expect(screen.getByRole('heading', { level: 2, name: 'Decreto Supremo N° 43 de 1990' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Limpiar filtros/i }));
    expect(screen.getByRole('status')).toHaveTextContent('Mostrando 40 de 40 normas');

    fireEvent.change(screen.getByLabelText('Tipo de norma'), { target: { value: 'Decreto Ley' } });
    expect(screen.getByRole('status')).toHaveTextContent('Mostrando 2 de 40 normas');
    expect(screen.getByRole('heading', { level: 2, name: 'Decreto Ley N° 701 de 1974' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { level: 2, name: 'Ley N° 19.473' })).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Tipo de norma'), { target: { value: '' } });
    fireEvent.change(screen.getByLabelText('Organismo fiscalizador'), {
      target: { value: 'Consejo de Monumentos Nacionales (CMN)' },
    });
    expect(screen.getByRole('heading', { level: 2, name: 'Decreto Supremo N° 43 de 1990' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Ley N° 17.288' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { level: 2, name: 'Decreto Supremo N° 430 de 1991' })).not.toBeInTheDocument();
  });

  it('filtra por categoría temática con los botones de categoría', () => {
    renderPage();
    const grupo = screen.getByRole('group', { name: 'Filtrar por categoría temática' });
    const boton = within(grupo).getByRole('button', { name: /Caza y fauna silvestre/ });
    fireEvent.click(boton);
    expect(boton).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('status')).toHaveTextContent('Mostrando 2 de 40 normas');
    expect(screen.getByRole('heading', { level: 2, name: 'Ley N° 19.473' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Decreto Supremo N° 5 de 1998' })).toBeInTheDocument();
  });

  it('abre la ficha completa accesible con enlace oficial BCN y permite cerrarla', () => {
    renderPage();
    fireEvent.change(screen.getByLabelText('Buscar por norma, número o especie'), {
      target: { value: 'Araucaria araucana' },
    });

    const card = screen.getByRole('heading', { level: 2, name: 'Decreto Supremo N° 43 de 1990' }).closest('article');
    expect(card).not.toBeNull();
    fireEvent.click(within(card as HTMLElement).getByRole('button', { name: /Ver ficha completa/i }));

    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByRole('heading', { level: 2, name: 'Decreto Supremo N° 43 de 1990' })).toBeInTheDocument();
    expect(within(dialog).getByText('Qué protege')).toBeInTheDocument();
    expect(within(dialog).getByText('Obligaciones principales')).toBeInTheDocument();
    expect(within(dialog).getByText('Prohibiciones principales')).toBeInTheDocument();
    expect(within(dialog).getByText('Sanciones')).toBeInTheDocument();
    expect(within(dialog).getByText('Estado de vigencia')).toBeInTheDocument();
    expect(within(dialog).getByText(/Verificado en BCN Ley Chile el 22 dic 2026/)).toBeInTheDocument();

    const link = within(dialog).getByRole('link', { name: /BCN Ley Chile — idNorma 8102/i });
    expect(link).toHaveAttribute('href', 'https://www.bcn.cl/leychile/navegar?idNorma=8102');
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');

    fireEvent.click(within(dialog).getByRole('button', { name: 'Cerrar' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('muestra un estado vacío útil y permite volver al inventario completo', () => {
    renderPage();
    fireEvent.change(screen.getByLabelText('Buscar por norma, número o especie'), {
      target: { value: 'especie-que-no-existe-xyz' },
    });
    expect(screen.getByText('Sin resultados para esta búsqueda')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Ver las 40 normas/i }));
    expect(screen.getByRole('status')).toHaveTextContent('Mostrando 40 de 40 normas');
  });
});
