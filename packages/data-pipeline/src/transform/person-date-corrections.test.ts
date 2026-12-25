import assert from 'node:assert/strict';
import { test } from 'node:test';
import { formatDates } from '../profile-model/index.ts';
import { loadSubjects } from './assemble.ts';
import { buildPeople } from './build-entities.ts';
import { transformPeople } from './index.ts';
import { correctPersonDates } from './person-date-corrections.ts';

const rows = transformPeople();

test('Newton has consistent Gregorian dates in both locale datasets and Profile inputs', () => {
  const newton = rows.find((row) => row.wdId === 'Q935');
  assert.ok(newton);
  for (const lang of ['en', 'ru'] as const) {
    assert.deepEqual(
      buildPeople(rows, lang).people.find(
        (candidate) => candidate.id === newton.id,
      )?.lifespan,
      {
        start: { year: 1643, month: 1 },
        end: { year: 1727, month: 3 },
      },
    );
  }
  const subject = loadSubjects().find((subject) => subject.qid === 'Q935');
  assert.ok(subject);
  assert.equal(subject.dateSpan.startYear, 1643);
  assert.equal(subject.dateSpan.endYear, 1727);
  assert.equal(formatDates(subject.dateSpan), '1643–1727');

  // Pantheon's full date says 1981 for Titus; its year column correctly says 81.
  assert.equal(rows.find((row) => row.wdId === 'Q1421')?.deathyear, 81);
});

test('a changed Newton source baseline requires review instead of a silent correction', () => {
  const newton = rows.find((row) => row.wdId === 'Q935');
  assert.ok(newton);
  assert.throws(
    () =>
      correctPersonDates({
        ...newton,
        name: newton.name ?? '',
        deathyear: 1728,
      }),
    /Pantheon dates changed/,
  );
});
