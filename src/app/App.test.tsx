import { render, screen } from '@testing-library/react';
import { expect, test } from 'vitest';

import App from './App';

test('renders the dashboard', async () => {
  render(<App />);
  expect(await screen.findByTestId('app-title')).toHaveTextContent('prototype');
});
