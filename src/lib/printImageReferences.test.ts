import { expect, it } from 'vitest';

import { noteImageReferences } from './printImageReferences';

it('targets only editable image destinations including Collab paths and reference definitions', () => {
  const text =
    '![One](old.png "Title")\n![Two]\\(Semester 2/missing.png)\n![[Pictures/old.png|Label]]\n![Three][choice]\n\n[choice]: <Pictures/A B.png>\n\n`![One](old.png)`';
  const refs = noteImageReferences(text);
  expect(refs.map((ref) => ref.raw)).toEqual([
    'old.png',
    'Semester 2/missing.png',
    'Pictures/old.png',
    'Pictures/A B.png',
  ]);
  expect(refs.map((ref) => text.slice(ref.from, ref.to))).toEqual([
    'old.png',
    'Semester 2/missing.png',
    'Pictures/old.png',
    '<Pictures/A B.png>',
  ]);
});
