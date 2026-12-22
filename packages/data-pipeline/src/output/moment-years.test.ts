import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseKeyMomentYears } from './moment-years.ts';

test('parses CE single years and full dates', () => {
  assert.deepEqual(parseKeyMomentYears('1687'), { startYear: 1687 });
  assert.deepEqual(parseKeyMomentYears('c. 1452'), { startYear: 1452 });
  assert.deepEqual(parseKeyMomentYears('AD 177'), { startYear: 177 });
  assert.deepEqual(parseKeyMomentYears('c. AD 30'), { startYear: 30 });
  assert.deepEqual(parseKeyMomentYears('12 October 1492'), {
    startYear: 1492,
  });
  assert.deepEqual(parseKeyMomentYears('14–15 April 1912'), {
    startYear: 1912,
  });
  assert.deepEqual(parseKeyMomentYears('30 April–1 May 1945'), {
    startYear: 1945,
  });
  assert.deepEqual(parseKeyMomentYears('April 3, 1973'), { startYear: 1973 });
  assert.deepEqual(parseKeyMomentYears('August 6–9, 1945'), {
    startYear: 1945,
  });
  assert.deepEqual(parseKeyMomentYears('2 February AD 962'), {
    startYear: 962,
  });
  assert.deepEqual(parseKeyMomentYears('By October 1503'), {
    startYear: 1503,
  });
});

test('parses BCE dates using astronomical year numbering (ADR 0001)', () => {
  assert.deepEqual(parseKeyMomentYears('1 BC'), { startYear: 0 });
  assert.deepEqual(parseKeyMomentYears('44 BC'), { startYear: -43 });
  assert.deepEqual(parseKeyMomentYears('15 March 44 BC'), { startYear: -43 });
  assert.deepEqual(parseKeyMomentYears('After 221 BC'), { startYear: -220 });
  assert.deepEqual(parseKeyMomentYears('399 BCE'), { startYear: -398 });
});

test('parses CE and BCE year spans and decades', () => {
  assert.deepEqual(parseKeyMomentYears('1508–1512'), {
    startYear: 1508,
    endYear: 1512,
  });
  assert.deepEqual(parseKeyMomentYears('214–212 BC'), {
    startYear: -213,
    endYear: -211,
  });
  assert.deepEqual(parseKeyMomentYears('AD 182–190'), {
    startYear: 182,
    endYear: 190,
  });
  assert.deepEqual(parseKeyMomentYears('c. AD 28–30'), {
    startYear: 28,
    endYear: 30,
  });
  assert.deepEqual(parseKeyMomentYears('AD 30 or 33'), {
    startYear: 30,
    endYear: 33,
  });
  assert.deepEqual(parseKeyMomentYears('September 1793–July 1794'), {
    startYear: 1793,
    endYear: 1794,
  });
  assert.deepEqual(parseKeyMomentYears('1780s'), {
    startYear: 1780,
    endYear: 1789,
  });
  assert.deepEqual(parseKeyMomentYears('380s BC'), {
    startYear: -388,
    endYear: -379,
  });
  assert.deepEqual(parseKeyMomentYears('AD 30s–60s'), {
    startYear: 30,
    endYear: 69,
  });
});

test('uses subject BCE lifespan when era marker is omitted', () => {
  assert.deepEqual(
    parseKeyMomentYears('44', { startYear: -99, endYear: -43 }),
    { startYear: -43 },
  );
  // Ascending unmarked ranges and far-pre-subject unmarked years on BCE subjects are CE
  assert.deepEqual(
    parseKeyMomentYears('1922–1923', { startYear: -1340, endYear: -1322 }),
    { startYear: 1922, endYear: 1923 },
  );
  assert.deepEqual(parseKeyMomentYears('1488–1489', { startYear: -800 }), {
    startYear: 1488,
    endYear: 1489,
  });
  assert.deepEqual(parseKeyMomentYears('1644', { startYear: -700 }), {
    startYear: 1644,
  });
});

test('omits unparseable and century-only dates cleanly', () => {
  assert.deepEqual(parseKeyMomentYears('After the Exodus'), {});
  assert.deepEqual(parseKeyMomentYears('Early in his reign'), {});
  assert.deepEqual(parseKeyMomentYears('5th century BC'), {});
  assert.deepEqual(parseKeyMomentYears('10th century AD'), {});
  assert.deepEqual(parseKeyMomentYears(''), {});
});
