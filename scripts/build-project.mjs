import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { writeCuttingSet, verifyCuttingSet } from './cutting-set.mjs';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
for (const script of [
  ['base-kit', 'generate-star.mjs'],
  ['bethlehem-star-laser-kit', 'generate-laser-kit.mjs'],
  ['christmas-star-colour-scheme', 'generate-colour-scheme.mjs'],
]) {
  execFileSync(process.execPath, [path.join(root, ...script)], { cwd: root, stdio: 'inherit' });
}
writeCuttingSet(root);
const result = verifyCuttingSet(root);
console.log(`Current cutting set: ${result.sheetCount} sheets, ${result.pieceCount} pieces, ${result.cutContours} closed cut contours. Physical tests pending.`);
