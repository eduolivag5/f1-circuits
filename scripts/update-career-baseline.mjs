#!/usr/bin/env node
/**
 * Genera src/data/career-baseline.json: estadísticas de carrera de cada piloto
 * (carreras, victorias, podios, títulos) HASTA EL FINAL de una temporada cerrada.
 *
 * En cada build, src/data/api.ts suma a esta base los resultados de las temporadas
 * posteriores (unas pocas peticiones), en lugar de hacer ~130 peticiones por piloto
 * que chocan con el límite de la API de Jolpica (~500/hora).
 *
 * Ejecutar una vez al año, al terminar la temporada:
 *   npm run f1:baseline            -> base hasta la temporada anterior a la actual
 *   npm run f1:baseline -- 2026    -> base hasta 2026 (incluida)
 */
import { writeFile } from 'node:fs/promises';

const BASE_URL = 'https://api.jolpi.ca/ergast/f1';
const OUT = new URL('../src/data/career-baseline.json', import.meta.url);
const GAP_MS = 1000;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let last = 0;

async function api(path) {
    for (let attempt = 0; ; attempt++) {
        const wait = last + GAP_MS - Date.now();
        if (wait > 0) await sleep(wait);
        last = Date.now();
        const res = await fetch(`${BASE_URL}${path}`, {
            headers: { 'User-Agent': 'f1-astro-site/1.0', Accept: 'application/json' },
        });
        if (res.ok) return (await res.json()).MRData;
        if ((res.status === 429 || res.status >= 500) && attempt < 6) {
            const retry = Number(res.headers.get('retry-after')) || 2 ** attempt * 5;
            console.log(`  ${res.status} en ${path}, reintentando en ${retry}s…`);
            await sleep(retry * 1000);
            continue;
        }
        throw new Error(`HTTP ${res.status} en ${path}`);
    }
}

/** Todos los resultados de carrera de una temporada (paginados de 100 en 100). */
async function seasonResults(year) {
    const rows = [];
    for (let offset = 0; ; offset += 100) {
        const d = await api(`/${year}/results.json?limit=100&offset=${offset}`);
        for (const race of d.RaceTable.Races)
            for (const r of race.Results) rows.push({ id: r.Driver.driverId, pos: Number(r.position) });
        if (offset + 100 >= Number(d.total)) return rows;
    }
}

const current = await api('/current/driverStandings.json?limit=100');
const currentSeason = Number(current.StandingsTable.season);
const season = Number(process.argv[2] ?? currentSeason - 1);
console.log(`Generando base de estadísticas hasta el final de ${season}…`);

// Pilotos: los de la temporada base y los de todas las posteriores
const ids = new Set();
for (let year = season; year <= currentSeason; year++) {
    const d = year === currentSeason ? current : await api(`/${year}/driverStandings.json?limit=100`);
    for (const s of d.StandingsTable.StandingsLists[0]?.DriverStandings ?? []) ids.add(s.Driver.driverId);
}

// Resultados posteriores a la base, para restarlos de los totales históricos
const after = [];
for (let year = season + 1; year <= currentSeason; year++) after.push(...(await seasonResults(year)));

const count = async (id, suffix = '') => Number((await api(`/drivers/${id}/results${suffix}.json?limit=1`)).total);

const drivers = {};
let firstDebut = season;
for (const id of [...ids].sort()) {
    process.stdout.write(`  ${id}… `);
    const first = await api(`/drivers/${id}/results.json?limit=1`);
    const debut = Number(first.RaceTable.Races[0]?.season ?? season);
    firstDebut = Math.min(firstDebut, debut);
    const [wins, p2, p3] = [await count(id, '/1'), await count(id, '/2'), await count(id, '/3')];
    const mine = after.filter((r) => r.id === id);
    drivers[id] = {
        debut,
        entries: Number(first.total) - mine.length,
        wins: wins - mine.filter((r) => r.pos === 1).length,
        podiums: wins + p2 + p3 - mine.filter((r) => r.pos <= 3).length,
        titles: 0,
    };
    console.log(JSON.stringify(drivers[id]));
}

console.log(`Campeones ${firstDebut}-${season}…`);
for (let year = firstDebut; year <= season; year++) {
    const d = await api(`/${year}/driverStandings/1.json`);
    const champion = d.StandingsTable.StandingsLists[0]?.DriverStandings[0]?.Driver.driverId;
    if (champion && drivers[champion]) drivers[champion].titles++;
}

await writeFile(OUT, JSON.stringify({ season, generatedAt: new Date().toISOString(), drivers }, null, 2) + '\n');
console.log(`✓ ${Object.keys(drivers).length} pilotos guardados en src/data/career-baseline.json`);
