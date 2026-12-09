import { screen } from '@testing-library/react';
import { App } from './App';
import { createApiMock } from './test/api';
import { renderWithProviders } from './test/utils';

describe('App', () => {
  it('opens the home page at the root', async () => {
    createApiMock({ 'GET /families': [] }).install();
    renderWithProviders(<App />, { route: '/' });
    expect(await screen.findByRole('heading', { name: 'Your families' })).toBeInTheDocument();
  });

  it('answers unknown addresses with a page that leads back', async () => {
    renderWithProviders(<App />, { route: '/nothing/here' });
    expect(await screen.findByRole('heading', { name: 'Page not found' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to your families' })).toHaveAttribute(
      'href',
      '/',
    );
    expect(document.title).toBe('Page not found – FamilyTree');
  });
});
