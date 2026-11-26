#!/usr/bin/env node
/**
 * Copia a public/flags solo las banderas que usa la web (países de los circuitos y
 * nacionalidades de los pilotos), desde el paquete flag-icons. Así se sirven desde
 * la propia web sin incluir las ~270 banderas del paquete.
 *
 *   npm run f1:flags
 *
 * Los códigos se leen de los mapas de src/data/api.ts y de los pilotos de src/data/data.ts.
 * Si en el futuro aparece un país nuevo, basta con volver a ejecutarlo.
 */
import { readFile, mkdir, copyFile, access } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const src = (code) => new URL(`node_modules/flag-icons/flags/4x3/${code}.svg`, root);
const dest = (code) => new URL(`public/flags/${code}.svg`, root);

const files = ['src/data/api.ts', 'src/data/data.ts'];
const codes = new Set();
for (const file of files) {
    const text = await readFile(new URL(file, root), 'utf8');
    // Códigos ISO entre comillas en los mapas de países y en `country: 'XX'` de los pilotos
    for (const [, code] of text.matchAll(/['"]([A-Z]{2})['"]/g)) codes.add(code.toLowerCase());
}

await mkdir(new URL('public/flags/', root), { recursive: true });
let copied = 0;
for (const code of [...codes].sort()) {
    try {
        await access(src(code));
        await copyFile(src(code), dest(code));
        copied++;
    } catch {
        console.warn(`  sin bandera para "${code}"`);
    }
}
console.log(`✓ ${copied} banderas copiadas en public/flags`);
