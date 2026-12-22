import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { Publications } from './Publications';

describe('Publications', () => {
  it('shows an honest empty state without fake create actions', () => {
    render(
      <MemoryRouter>
        <Publications />
      </MemoryRouter>,
    );

    expect(screen.getByRole('heading', { level: 1, name: 'Publicaciones' })).toBeInTheDocument();
    expect(screen.getByText('Aún no hay publicaciones disponibles')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /nueva publicación|crear publicación/i })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: /ir a misiones/i })).toHaveAttribute('href', '/dashboard/missions');
  });
});
