import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { overwriteGetLocale } from '../../../shared/paraglide/runtime.js';
import { HelpPanel } from './HelpPanel';

afterEach(() => {
  cleanup();
  overwriteGetLocale(() => 'en');
});

function renderHelp(overrides: Partial<Parameters<typeof HelpPanel>[0]> = {}) {
  return render(<HelpPanel isOpen={true} onClose={vi.fn()} {...overrides} />);
}

test('renders nothing when closed', () => {
  const { container } = renderHelp({ isOpen: false });
  expect(container.querySelector('[role="dialog"]')).toBeNull();
});

test('shows updated Timeline help notes and About & attribution together without retired Zoom or Detail Level notes', () => {
  const { getByRole, container } = renderHelp();

  expect(getByRole('dialog', { name: 'Help & About' })).toBeTruthy();
  expect(container.textContent).toContain('How to read the timeline');
  expect(container.textContent).toContain('Lines and dots');
  expect(container.textContent).toContain('Profiles & Search');
  expect(container.textContent).toContain('Pantheon 2.0');
  expect(container.textContent).toContain('MIT License');
  expect(getByRole('link', { name: /Full data license/i })).toBeTruthy();
  expect(getByRole('link', { name: /View source on GitHub/i })).toBeTruthy();

  // Retired instructions must not appear
  expect(container.textContent).not.toMatch(/Detail Level/i);
  expect(container.textContent).not.toMatch(/Zoom with|pinching|\+ and −/i);
});

test('renders localized Russian Help & About modal cleanly', () => {
  overwriteGetLocale(() => 'ru');
  const { getByRole, container } = renderHelp();

  expect(getByRole('dialog', { name: 'Справка и о проекте' })).toBeTruthy();
  expect(container.textContent).toContain('Как читать шкалу');
  expect(container.textContent).toContain('О проекте');
  expect(container.textContent).toContain('Pantheon 2.0');
  expect(container.textContent).not.toMatch(/Уровень детализации|масштаб/i);
});

test('calls onClose on Escape and from the close button', () => {
  const onClose = vi.fn();
  const { getByLabelText } = renderHelp({ onClose });

  fireEvent.keyDown(document, { key: 'Escape' });
  fireEvent.click(getByLabelText('Close help'));

  expect(onClose).toHaveBeenCalledTimes(2);
});
