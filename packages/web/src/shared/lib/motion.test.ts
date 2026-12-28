import { afterEach, expect, test, vi } from 'vitest';
import {
  motionDurationMs,
  scrollBehavior,
  scrollIntoViewRespectingMotion,
} from './motion';

afterEach(() => {
  vi.unstubAllGlobals();
});

test('motionDurationMs reads a ms-suffixed custom property from :root', () => {
  document.documentElement.style.setProperty(
    '--motion-duration-test-ms',
    '250ms',
  );
  expect(motionDurationMs('--motion-duration-test-ms')).toBe(250);
});

test('motionDurationMs reads an s-suffixed custom property as milliseconds', () => {
  document.documentElement.style.setProperty(
    '--motion-duration-test-s',
    '0.3s',
  );
  expect(motionDurationMs('--motion-duration-test-s')).toBe(300);
});

test('motionDurationMs caches the first read, ignoring a later value change', () => {
  document.documentElement.style.setProperty(
    '--motion-duration-test-cache',
    '100ms',
  );
  expect(motionDurationMs('--motion-duration-test-cache')).toBe(100);

  document.documentElement.style.setProperty(
    '--motion-duration-test-cache',
    '900ms',
  );
  expect(motionDurationMs('--motion-duration-test-cache')).toBe(100);
});

test('motionDurationMs falls back to 0 for an undefined custom property and returns 0 under prefers-reduced-motion', () => {
  expect(motionDurationMs('--motion-duration-test-missing')).toBe(0);
  vi.stubGlobal('matchMedia', () => ({
    matches: true,
    addEventListener: () => {},
  }));
  expect(motionDurationMs('--motion-duration-test-ms')).toBe(0);
});

test('scrollBehavior and scrollIntoViewRespectingMotion honor prefers-reduced-motion', () => {
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  expect(scrollBehavior()).toBe('smooth');
  const el = document.createElement('div');
  const scrollIntoView = vi.fn();
  el.scrollIntoView = scrollIntoView;
  scrollIntoViewRespectingMotion(el);
  expect(scrollIntoView).toHaveBeenCalledWith({
    block: 'center',
    behavior: 'smooth',
  });

  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  expect(scrollBehavior()).toBe('instant');
  scrollIntoViewRespectingMotion(el, { block: 'nearest' });
  expect(scrollIntoView).toHaveBeenLastCalledWith({
    block: 'nearest',
    behavior: 'instant',
  });
});
