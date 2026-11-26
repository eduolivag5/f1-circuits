/**
 * Datos dinámicos de F1 obtenidos en tiempo de build desde la API de Jolpica
 * (sucesora de Ergast: https://github.com/jolpica/jolpica-f1).
 *
 * - Clasificaciones, calendario, parrilla y estadísticas de carrera salen de la API.
 * - Lo editorial (colores, descripciones de circuitos, fichas técnicas, noticias,
 *   normativa) sigue en `data.ts` y se fusiona por ID.
 * - Si la API falla se usan los datos estáticos de `data.ts`, así el build nunca se rompe.
 * - Las estadísticas de carrera parten de `career-baseline.json` (generado con
 *   `npm run f1:baseline` una vez al año) y se les suman los resultados de la temporada actual.
 *
 * Las respuestas se cachean en disco (node_modules/.cache/f1-api) durante
 * F1_API_CACHE_TTL_HOURS horas (6 por defecto) para no agotar el límite de la API
 * (~500 peticiones/hora) al reiniciar el servidor de desarrollo.
 */
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile, stat } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { CIRCUITS, DRIVERS, TEAMS, type Circuit, type Driver, type Team } from './data';
import BASELINE from './career-baseline.json';
import { tr, LOCALE_TAG, type Lang } from '../i18n/utils';

const BASE_URL = 'https://api.jolpi.ca/ergast/f1';
const OPENF1_URL = 'https://api.openf1.org/v1';
const CACHE_DIR = path.join(process.cwd(), 'node_modules', '.cache', 'f1-api');
const CACHE_TTL_MS = Number(process.env.F1_API_CACHE_TTL_HOURS ?? 6) * 3_600_000;
const MIN_GAP_MS = 300; // Jolpica permite ~4 peticiones/segundo
const PUBLIC_DIR = path.join(process.cwd(), 'public');

// ---------------------------------------------------------------------------
// Correspondencia entre los IDs de la API y los IDs locales (rutas e imágenes)
// ---------------------------------------------------------------------------

const DRIVER_ID_MAP: Record<string, string> = {
    max_verstappen: 'verstappen',
    arvid_lindblad: 'lindblad',
};

const TEAM_ID_MAP: Record<string, string> = {
    red_bull: 'redbull',
    aston_martin: 'astonmartin',
    sauber: 'audi',
};

const CIRCUIT_ID_MAP: Record<string, string> = {
    albert_park: 'australia',
    shanghai: 'china',
    suzuka: 'japan',
    bahrain: 'bahrain',
    jeddah: 'jeddah',
    miami: 'miami',
    villeneuve: 'canada',
    monaco: 'monaco',
    catalunya: 'barcelona',
    red_bull_ring: 'austria',
    silverstone: 'great-britain',
    spa: 'belgium',
    hungaroring: 'hungary',
    zandvoort: 'netherlands',
    monza: 'italy',
    madring: 'madrid',
    baku: 'azerbaijan',
    marina_bay: 'singapore',
    americas: 'austin',
    rodriguez: 'mexico',
    interlagos: 'brazil',
    vegas: 'las-vegas',
    losail: 'qatar',
    yas_marina: 'abu-dhabi',
};

const NATIONALITY_TO_ISO: Record<string, string> = {
    American: 'US', Argentine: 'AR', Australian: 'AU', Austrian: 'AT', Belgian: 'BE',
    Brazilian: 'BR', British: 'GB', Canadian: 'CA', Chinese: 'CN', Danish: 'DK',
    Dutch: 'NL', Finnish: 'FI', French: 'FR', German: 'DE', Indian: 'IN',
    Irish: 'IE', Italian: 'IT', Japanese: 'JP', Mexican: 'MX', Monegasque: 'MC',
    'New Zealander': 'NZ', Polish: 'PL', Russian: 'RU', Spanish: 'ES', Swedish: 'SE',
    Swiss: 'CH', Thai: 'TH',
};

/** Nombre de país de la API (Circuit.Location.country) → código ISO para la bandera. */
const COUNTRY_TO_ISO: Record<string, string> = {
    Australia: 'AU', Austria: 'AT', Azerbaijan: 'AZ', Bahrain: 'BH', Belgium: 'BE', Brazil: 'BR',
    Canada: 'CA', China: 'CN', France: 'FR', Germany: 'DE', Hungary: 'HU', Italy: 'IT', Japan: 'JP',
    Malaysia: 'MY', Mexico: 'MX', Monaco: 'MC', Netherlands: 'NL', Portugal: 'PT', Qatar: 'QA',
    'Saudi Arabia': 'SA', Singapore: 'SG', 'South Africa': 'ZA', Spain: 'ES', Turkey: 'TR',
    UAE: 'AE', UK: 'GB', USA: 'US', 'United States': 'US', 'United Kingdom': 'GB',
};

/** País de cada circuito local, para cuando no hay datos de la API. */
const CIRCUIT_COUNTRY: Record<string, string> = {
    australia: 'AU', china: 'CN', japan: 'JP', bahrain: 'BH', jeddah: 'SA', miami: 'US', canada: 'CA',
    monaco: 'MC', barcelona: 'ES', austria: 'AT', 'great-britain': 'GB', belgium: 'BE', hungary: 'HU',
    netherlands: 'NL', italy: 'IT', madrid: 'ES', azerbaijan: 'AZ', singapore: 'SG', austin: 'US',
    mexico: 'MX', brazil: 'BR', 'las-vegas': 'US', qatar: 'QA', 'abu-dhabi': 'AE',
};

/** Nombre en español de cada Gran Premio (por ID local de circuito). */
const GP_NAME_ES: Record<string, string> = {
    australia: 'GP de Australia', china: 'GP de China', japan: 'GP de Japón', bahrain: 'GP de Baréin',
    jeddah: 'GP de Arabia Saudí', miami: 'GP de Miami', canada: 'GP de Canadá', monaco: 'GP de Mónaco',
    barcelona: 'GP de Barcelona-Cataluña', austria: 'GP de Austria', 'great-britain': 'GP de Gran Bretaña',
    belgium: 'GP de Bélgica', hungary: 'GP de Hungría', netherlands: 'GP de los Países Bajos', italy: 'GP de Italia',
    madrid: 'GP de España', azerbaijan: 'GP de Azerbaiyán', sepang: 'GP de Baréin (en Malasia)', singapore: 'GP de Singapur',
    austin: 'GP de Estados Unidos', mexico: 'GP de Ciudad de México', brazil: 'GP de Brasil', 'las-vegas': 'GP de Las Vegas',
    qatar: 'GP de Catar', 'abu-dhabi': 'GP de Abu Dabi',
};

/** Nombre del país en el idioma pedido, a partir de su código ISO (Intl, sin tablas). */
const countryName = (iso: string, lang: Lang) => {
    if (!iso) return '';
    try {
        return new Intl.DisplayNames([LOCALE_TAG[lang]], { type: 'region' }).of(iso) ?? iso;
    } catch {
        return iso;
    }
};

/** Ciudades con nombre distinto en español. */
const LOCALITY_ES: Record<string, string> = {
    'Mexico City': 'Ciudad de México', 'Abu Dhabi': 'Abu Dabi', 'Montreal': 'Montreal', 'São Paulo': 'São Paulo',
};

const toLocalDriverId = (apiId: string) => DRIVER_ID_MAP[apiId] ?? apiId.replace(/_/g, '-');
const toLocalTeamId = (apiId: string) => TEAM_ID_MAP[apiId] ?? apiId.replace(/_/g, '');
const toLocalCircuitId = (apiId: string) => CIRCUIT_ID_MAP[apiId] ?? apiId.replace(/_/g, '-');
const publicFile = (rel: string) => (existsSync(path.join(PUBLIC_DIR, rel)) ? `/${rel}` : null);

// ---------------------------------------------------------------------------
// Cliente HTTP: cola con separación mínima, reintentos y caché en disco
// ---------------------------------------------------------------------------

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
let queue: Promise<unknown> = Promise.resolve();

function throttled<T>(fn: () => Promise<T>): Promise<T> {
    const run = queue.then(fn, fn);
    queue = run.then(() => sleep(MIN_GAP_MS), () => sleep(MIN_GAP_MS));
    return run;
}

async function fetchWithRetry(url: string, attempts = 4): Promise<unknown> {
    for (let i = 0; ; i++) {
        try {
            // Cloudflare rechaza (403) el User-Agent por defecto de Node, hay que enviar uno propio
            const res = await fetch(url, {
                headers: { 'User-Agent': 'f1-astro-site/1.0', Accept: 'application/json' },
                signal: AbortSignal.timeout(15_000),
            });
            if (res.ok) return await res.json();
            if (res.status !== 429 && res.status < 500) throw new Error(`HTTP ${res.status}`);
            const retryAfter = Number(res.headers.get('retry-after'));
            if (i + 1 >= attempts) throw new Error(`HTTP ${res.status}`);
            await sleep(retryAfter > 0 ? retryAfter * 1000 : 1000 * 2 ** i);
        } catch (err) {
            if (i + 1 >= attempts) throw err;
            await sleep(1000 * 2 ** i);
        }
    }
}

const memo = new Map<string, Promise<any>>();

/** @param ttlMs tiempo de validez de la caché en disco (Infinity para datos históricos que no cambian) */
function getJson<T = any>(url: string, ttlMs = CACHE_TTL_MS): Promise<T> {
    if (!memo.has(url)) memo.set(url, loadJson(url, ttlMs));
    return memo.get(url)!;
}

async function loadJson(url: string, ttlMs: number): Promise<unknown> {
    const file = path.join(CACHE_DIR, createHash('sha1').update(url).digest('hex') + '.json');
    let stale: unknown;
    try {
        const info = await stat(file);
        const cached = JSON.parse(await readFile(file, 'utf8'));
        if (Date.now() - info.mtimeMs < ttlMs) return cached;
        stale = cached;
    } catch { /* sin caché */ }

    try {
        const data = await throttled(() => fetchWithRetry(url));
        await mkdir(CACHE_DIR, { recursive: true });
        await writeFile(file, JSON.stringify(data));
        return data;
    } catch (err) {
        if (stale !== undefined) {
            console.warn(`[f1-api] ${url} falló, usando caché caducada:`, (err as Error).message);
            return stale;
        }
        throw err;
    }
}

const ergast = (p: string, ttlMs?: number) => getJson(`${BASE_URL}${p}`, ttlMs).then((d: any) => d.MRData);

async function withFallback<T>(label: string, fn: () => Promise<T>, fallback: () => T): Promise<T> {
    try {
        return await fn();
    } catch (err) {
        console.warn(`[f1-api] ${label}: no se pudo obtener de la API, usando datos estáticos.`, (err as Error).message);
        return fallback();
    }
}

// ---------------------------------------------------------------------------
// Tipos enriquecidos
// ---------------------------------------------------------------------------

export interface LiveDriver extends Driver {
    apiId: string;
    /** Código de 3 letras de retransmisión (VER, HAM…). */
    code: string;
    image: string;
    /** Posición en el campeonato actual (0 si no ha puntuado aún). */
    position: number;
    seasonWins: number;
    /** true si corrió la última carrera (forma parte de la parrilla actual). */
    onGrid: boolean;
}

export interface LiveTeam extends Team {
    position: number;
    points: number;
    seasonWins: number;
}

export interface LiveCircuit extends Omit<Circuit, 'description'> {
    /** Descripción en el idioma pedido. */
    description: string;
    /** Fecha y hora de salida de la carrera (ISO, UTC). */
    raceDate: string;
    sprint: boolean;
    trackImage: string | null;
    /** Código ISO del país (para la bandera), o '' si se desconoce. */
    countryCode: string;
    country: string;
    detailImage: string | null;
}

// ---------------------------------------------------------------------------
// Llamadas de bajo nivel
// ---------------------------------------------------------------------------

const rawDriverStandings = () =>
    ergast('/current/driverStandings.json?limit=100').then((d) => {
        const list = d.StandingsTable.StandingsLists[0];
        return { round: Number(list?.round ?? 0), season: d.StandingsTable.season, rows: (list?.DriverStandings ?? []) as any[] };
    });

const rawConstructorStandings = () =>
    ergast('/current/constructorStandings.json?limit=100').then(
        (d) => (d.StandingsTable.StandingsLists[0]?.ConstructorStandings ?? []) as any[],
    );

const rawCalendar = () => ergast('/current.json?limit=100').then((d) => d.RaceTable.Races as any[]);

const rawLastResults = () =>
    ergast('/current/last/results.json?limit=100').then((d) => (d.RaceTable.Races[0]?.Results ?? []) as any[]);

interface CareerStats {
    entries: number;
    wins: number;
    podiums: number;
    titles: number;
}

/** Todos los resultados de carrera de una temporada (paginados de 100 en 100). */
async function seasonResults(year: number, ttlMs?: number): Promise<{ id: string; pos: number }[]> {
    const rows: { id: string; pos: number }[] = [];
    for (let offset = 0; ; offset += 100) {
        const d = await ergast(`/${year}/results.json?limit=100&offset=${offset}`, ttlMs);
        for (const race of d.RaceTable.Races)
            for (const r of race.Results) rows.push({ id: r.Driver.driverId, pos: Number(r.position) });
        if (offset + 100 >= Number(d.total)) return rows;
    }
}

/**
 * Estadísticas de carrera = línea base (career-baseline.json, hasta una temporada
 * cerrada) + resultados de las temporadas posteriores. Así cada build solo necesita
 * unas pocas peticiones en vez de varias por piloto.
 */
const careerStats = memoize(async () => {
    const [calendar, standings] = await Promise.all([rawCalendar(), rawDriverStandings()]);
    const currentSeason = Number(standings.season);
    const seasonFinished = calendar.length > 0 && standings.round >= calendar.length;

    const stats = new Map<string, CareerStats>(
        Object.entries(BASELINE.drivers).map(([id, s]) => [id, { ...s }]),
    );
    const get = (id: string) => {
        if (!stats.has(id)) stats.set(id, { entries: 0, wins: 0, podiums: 0, titles: 0 });
        return stats.get(id)!;
    };

    for (let year = BASELINE.season + 1; year <= currentSeason; year++) {
        const closed = year < currentSeason;
        for (const r of await seasonResults(year, closed ? Infinity : undefined)) {
            const s = get(r.id);
            s.entries++;
            if (r.pos === 1) s.wins++;
            if (r.pos <= 3) s.podiums++;
        }
        if (closed || seasonFinished) {
            const d = await ergast(`/${year}/driverStandings/1.json`, closed ? Infinity : undefined);
            const champion = d.StandingsTable.StandingsLists[0]?.DriverStandings[0]?.Driver.driverId;
            if (champion) get(champion).titles++;
        }
    }
    return { stats, inBaseline: (id: string) => id in BASELINE.drivers };
});

/** Para pilotos que no están en la línea base: totales directos (ya incluyen la temporada actual). */
async function careerStatsFromApi(apiId: string): Promise<CareerStats> {
    const count = (suffix = '') =>
        ergast(`/drivers/${apiId}/results${suffix}.json?limit=1`).then((d) => Number(d.total));
    const [entries, wins, p2, p3] = await Promise.all([count(), count('/1'), count('/2'), count('/3')]);
    return { entries, wins, podiums: wins + p2 + p3, titles: 0 };
}

/**
 * Las fotos oficiales vienen por defecto a 93x93 px (`.transform/1col/image.png`).
 * Variantes disponibles: 1col (93px), 2col (206px), 4col (432px) o sin transform (840px).
 */
const HEADSHOT_VARIANT = '4col';
const resizeHeadshot = (url: string) =>
    url.replace(/\.transform\/\d+col\/image\.png$/, `.transform/${HEADSHOT_VARIANT}/image.png`);

/** Foto oficial (OpenF1) por dorsal, a partir de la última sesión disputada. */
const openF1Headshots = memoize(async () => {
    const rows = await getJson<any[]>(`${OPENF1_URL}/drivers?session_key=latest`);
    return new Map(
        rows.filter((r) => r.headshot_url).map((r) => [String(r.driver_number), resizeHeadshot(r.headshot_url)]),
    );
});

/** Para pilotos que no estuvieron en la última sesión: su foto más reciente en cualquier sesión. */
async function openF1HeadshotByNumber(number: string): Promise<string | undefined> {
    const rows = await getJson<any[]>(`${OPENF1_URL}/drivers?driver_number=${encodeURIComponent(number)}`);
    const url = rows.findLast((r) => r.headshot_url)?.headshot_url;
    return url ? resizeHeadshot(url) : undefined;
}

function memoize<T>(fn: () => Promise<T>): () => Promise<T> {
    let p: Promise<T> | undefined;
    return () => (p ??= fn());
}

// ---------------------------------------------------------------------------
// API pública
// ---------------------------------------------------------------------------

const staticTeams = (): Record<string, LiveTeam> =>
    Object.fromEntries(
        Object.values(TEAMS).map((t) => [t.id, { ...t, position: t.rank2025, points: 0, seasonWins: 0 }]),
    );

/** Equipos con su clasificación actual, ordenados por posición. */
export const getTeams = memoize(() =>
    withFallback<Record<string, LiveTeam>>(
        'equipos',
        async () => {
            const rows = await rawConstructorStandings();
            if (!rows.length) return staticTeams();
            const teams: Record<string, LiveTeam> = {};
            for (const row of rows) {
                const id = toLocalTeamId(row.Constructor.constructorId);
                const base: Team = TEAMS[id] ?? {
                    id,
                    name: row.Constructor.name,
                    fullName: row.Constructor.name,
                    baseColor: '#888888',
                    secondaryColor: '#FFFFFF',
                    rank2025: 0,
                };
                teams[id] = { ...base, position: Number(row.position), points: Number(row.points), seasonWins: Number(row.wins) };
            }
            return teams;
        },
        staticTeams,
    ),
);

const codeFromName = (name: string) =>
    (name.split(' ').pop() ?? name).normalize('NFD').replace(/[̀-ͯ]/g, '').slice(0, 3).toUpperCase();

const staticDrivers = (): LiveDriver[] =>
    DRIVERS.map((d) => ({
        ...d,
        apiId: d.id,
        code: codeFromName(d.name),
        image: publicFile(`drivers/${d.id}.png`) ?? '/f1_car.svg',
        position: 0,
        seasonWins: 0,
        onGrid: true,
    }));

/**
 * Todos los pilotos de la temporada: la parrilla de la última carrera más los que
 * han puntuado o participado (suplentes). Cada uno con estadísticas de carrera reales.
 */
export const getAllDrivers = memoize(() =>
    withFallback<LiveDriver[]>(
        'pilotos',
        async () => {
            const [standings, lastResults] = await Promise.all([rawDriverStandings(), rawLastResults()]);
            if (!standings.rows.length && !lastResults.length) return staticDrivers();

            const gridTeam = new Map<string, { team: string; number: string }>(
                lastResults.map((r) => [r.Driver.driverId, { team: r.Constructor.constructorId, number: r.number }]),
            );
            const standingById = new Map(standings.rows.map((s) => [s.Driver.driverId, s]));

            // Orden: parrilla actual primero, luego el resto de la clasificación
            const apiDrivers = new Map<string, any>();
            for (const r of lastResults) apiDrivers.set(r.Driver.driverId, r.Driver);
            for (const s of standings.rows) if (!apiDrivers.has(s.Driver.driverId)) apiDrivers.set(s.Driver.driverId, s.Driver);

            const career = await careerStats().catch((err) => {
                console.warn('[f1-api] estadísticas de carrera no disponibles:', err.message);
                return null;
            });

            const drivers: LiveDriver[] = [];
            for (const [apiId, info] of apiDrivers) {
                const id = toLocalDriverId(apiId);
                const local = DRIVERS.find((d) => d.id === id);
                const standing = standingById.get(apiId);
                const grid = gridTeam.get(apiId);
                const constructors = standing?.Constructors ?? [];
                const apiTeam = grid?.team ?? constructors[constructors.length - 1]?.constructorId;

                const staticStats: CareerStats = local
                    ? { entries: local.entries, wins: local.wins, podiums: local.podiums, titles: local.titles }
                    : { entries: 0, wins: 0, podiums: 0, titles: 0 };
                let stats = career?.stats.get(apiId) ?? staticStats;
                if (career && !career.inBaseline(apiId)) {
                    // Piloto nuevo respecto a la línea base: consultar sus totales directamente
                    stats = await careerStatsFromApi(apiId).catch(() => stats);
                }
                const { entries, wins, podiums, titles } = stats;

                drivers.push({
                    id,
                    apiId,
                    code: info.code ?? codeFromName(local?.name ?? info.familyName),
                    name: local?.name ?? `${info.givenName} ${info.familyName}`,
                    teamId: apiTeam ? toLocalTeamId(apiTeam) : (local?.teamId ?? ''),
                    number: grid?.number ?? info.permanentNumber ?? local?.number ?? '',
                    country: local?.country ?? NATIONALITY_TO_ISO[info.nationality] ?? '',
                    wins,
                    podiums,
                    entries,
                    titles,
                    rank2025: local?.rank2025 ?? 0,
                    points: Number(standing?.points ?? 0),
                    position: Number(standing?.position ?? 0),
                    seasonWins: Number(standing?.wins ?? 0),
                    onGrid: grid !== undefined || !lastResults.length,
                    image: publicFile(`drivers/${id}.png`) ?? '',
                });
            }

            // Fotos: OpenF1 (oficial) -> PNG local en /public/drivers -> icono genérico
            const headshots = await openF1Headshots().catch((err) => {
                console.warn('[f1-api] fotos de OpenF1 no disponibles:', err.message);
                return null;
            });
            for (const d of drivers) {
                let photo = headshots?.get(d.number);
                if (!photo && headshots && !d.image && d.number) {
                    // No estuvo en la última sesión (p. ej. suplente) y no hay foto local
                    photo = await openF1HeadshotByNumber(d.number).catch(() => undefined);
                }
                d.image = photo ?? (d.image || '/f1_car.svg');
            }
            return drivers;
        },
        staticDrivers,
    ),
);

/** Parrilla actual (pilotos que corrieron la última carrera). */
export const getDrivers = () => getAllDrivers().then((all) => all.filter((d) => d.onGrid));

/** Clasificación de pilotos ordenada por puntos. */
export const getDriverStandings = () =>
    getAllDrivers().then((all) =>
        [...all]
            .filter((d) => d.position > 0 || d.onGrid)
            .sort((a, b) => (a.position || 99) - (b.position || 99) || b.points - a.points),
    );

// ---------------------------------------------------------------------------
// Calendario
// ---------------------------------------------------------------------------

/** Abreviaturas de mes para mostrar fechas, por idioma. */
const MONTHS: Record<Lang, string[]> = {
    es: ['ENE', 'FEB', 'MAR', 'ABR', 'MAY', 'JUN', 'JUL', 'AGO', 'SEP', 'OCT', 'NOV', 'DIC'],
    en: ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'],
};
/** Convierte las fechas estáticas de data.ts ("06-08 MAR", en inglés) al idioma pedido. */
const localizeStaticDate = (date: string, lang: Lang) =>
    date.replace(/[A-Z]{3}/g, (m) => MONTHS[lang][MONTHS.en.indexOf(m)] ?? m);

function formatRange(startIso: string, endIso: string, lang: Lang): string {
    const s = new Date(`${startIso}T00:00:00Z`);
    const e = new Date(`${endIso}T00:00:00Z`);
    const dd = (d: Date) => String(d.getUTCDate()).padStart(2, '0');
    const mm = (d: Date) => MONTHS[lang][d.getUTCMonth()];
    return s.getUTCMonth() === e.getUTCMonth()
        ? `${dd(s)}-${dd(e)} ${mm(e)}`
        : `${dd(s)} ${mm(s)} - ${dd(e)} ${mm(e)}`;
}

function shiftDays(iso: string, days: number): string {
    const d = new Date(`${iso}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + days);
    return d.toISOString().slice(0, 10);
}

const staticCalendar = (lang: Lang): LiveCircuit[] =>
    CIRCUITS.map((c) => ({
        ...c,
        name: lang === 'es' ? GP_NAME_ES[c.id] ?? c.name : c.name,
        date: localizeStaticDate(c.date, lang),
        description: tr(c.description, lang, `la descripción del circuito ${c.id}`),
        raceDate: '',
        sprint: false,
        countryCode: CIRCUIT_COUNTRY[c.id] ?? '',
        country: countryName(CIRCUIT_COUNTRY[c.id] ?? '', lang),
        trackImage: publicFile(`Circuits/nuevos/${c.id}.svg`),
        detailImage: publicFile(`Circuits/details/${c.id}.avif`),
    }));

const FALLBACK_DESCRIPTION: Record<Lang, (circuit: string, city: string, country: string) => string> = {
    es: (circuit, city, country) => `Se disputa en el circuito ${circuit} (${city}, ${country}).`,
    en: (circuit, city, country) => `Held at ${circuit} (${city}, ${country}).`,
};

const calendarCache = new Map<Lang, Promise<LiveCircuit[]>>();

/** Calendario de la temporada actual en el idioma pedido, fusionado con las fichas de `data.ts`. */
export function getCalendar(lang: Lang = 'es'): Promise<LiveCircuit[]> {
    if (!calendarCache.has(lang)) {
        calendarCache.set(lang, withFallback<LiveCircuit[]>(
            'calendario',
            async () => {
                const races = await rawCalendar();
                if (!races.length) return staticCalendar(lang);
                return races.map((race) => {
                    const id = toLocalCircuitId(race.Circuit.circuitId);
                    const local = CIRCUITS.find((c) => c.id === id);
                    const start = race.FirstPractice?.date ?? shiftDays(race.date, -2);
                    const iso = COUNTRY_TO_ISO[race.Circuit.Location.country] ?? CIRCUIT_COUNTRY[id] ?? '';
                    const apiCity = race.Circuit.Location.locality;
                    const city = lang === 'es' ? LOCALITY_ES[apiCity] ?? apiCity : apiCity;
                    const country = countryName(iso, lang) || race.Circuit.Location.country;
                    return {
                        round: Number(race.round),
                        id,
                        name: lang === 'es' ? GP_NAME_ES[id] ?? race.raceName.replace('Grand Prix', 'GP') : race.raceName.replace('Grand Prix', 'GP'),
                        location: city,
                        date: formatRange(start, race.date, lang),
                        description: local
                            ? tr(local.description, lang, `la descripción del circuito ${id}`)
                            : FALLBACK_DESCRIPTION[lang](race.Circuit.circuitName, city, country),
                        specs: local?.specs ?? { firstGP: '—', laps: 0, length: '—', distance: '—', record: '—' },
                        raceDate: `${race.date}T${race.time ?? '12:00:00Z'}`,
                        sprint: Boolean(race.Sprint),
                        countryCode: iso,
                        country,
                        trackImage: publicFile(`Circuits/nuevos/${id}.svg`),
                        detailImage: publicFile(`Circuits/details/${id}.avif`),
                    };
                });
            },
            () => staticCalendar(lang),
        ));
    }
    return calendarCache.get(lang)!;
}

/** true si la carrera ya se ha disputado (salida + 3 h). */
export function isRaceFinished(circuit: LiveCircuit, now = new Date()): boolean {
    if (!circuit.raceDate) {
        // Datos estáticos: interpretar el último día del texto "DD-DD MMM"
        const parts = circuit.date.split(' ');
        const last = parts[parts.length - 1];
        const month = MONTHS.es.indexOf(last) >= 0 ? MONTHS.es.indexOf(last) : MONTHS.en.indexOf(last);
        const day = parseInt(parts[parts.length - 2].split('-').pop() || '1');
        return new Date(now.getFullYear(), month, day + 1) < now;
    }
    return new Date(circuit.raceDate).getTime() + 3 * 3_600_000 < now.getTime();
}

/** Próxima carrera por disputar (o la última si la temporada ha terminado) y su índice. */
export async function getNextRace(lang: Lang = 'es', now = new Date()) {
    const calendar = await getCalendar(lang);
    const index = calendar.findIndex((c) => !isRaceFinished(c, now));
    const i = index === -1 ? calendar.length - 1 : index;
    return { race: calendar[i], index: i, seasonOver: index === -1, calendar };
}

// ---------------------------------------------------------------------------
// Resultados de cada Gran Premio de la temporada
// ---------------------------------------------------------------------------

export interface ResultRow {
    position: number;
    /** "1", "2"… o letra de la API: R (abandono), D (descalificado), W (retirado antes de salir), N (no clasificado). */
    positionText: string;
    driverId: string; // ID local (rutas e imágenes)
    code: string;
    name: string;
    number: string;
    teamId: string;
    teamName: string;
    grid: number;
    laps: number;
    status: string;
    /** Tiempo total (ganador) o diferencia ("+5.123"). */
    time?: string;
    points: number;
    fastestLapRank?: number;
    fastestLapTime?: string;
    /** Solo clasificación del sábado. */
    q1?: string;
    q2?: string;
    q3?: string;
}

export interface RaceWeekend {
    round: number;
    race: ResultRow[];
    sprint: ResultRow[] | null;
    qualifying: ResultRow[] | null;
}

const toResultRow = (r: any): ResultRow => {
    const apiId = r.Driver.driverId;
    const local = DRIVERS.find((d) => d.id === toLocalDriverId(apiId));
    return {
        position: Number(r.position),
        positionText: r.positionText ?? r.position,
        driverId: toLocalDriverId(apiId),
        code: r.Driver.code ?? codeFromName(r.Driver.familyName),
        name: local?.name ?? `${r.Driver.givenName} ${r.Driver.familyName}`,
        number: r.number,
        teamId: toLocalTeamId(r.Constructor.constructorId),
        teamName: TEAMS[toLocalTeamId(r.Constructor.constructorId)]?.name ?? r.Constructor.name,
        grid: Number(r.grid ?? 0),
        laps: Number(r.laps ?? 0),
        status: r.status ?? '',
        time: r.Time?.time,
        points: Number(r.points ?? 0),
        fastestLapRank: r.FastestLap ? Number(r.FastestLap.rank) : undefined,
        fastestLapTime: r.FastestLap?.Time?.time,
        q1: r.Q1,
        q2: r.Q2,
        q3: r.Q3,
    };
};

/**
 * Todas las carreras de la temporada de un tipo (results, sprint, qualifying), paginadas de
 * 100 en 100 filas. Una carrera puede quedar partida entre dos páginas: se fusionan por ronda.
 * Para "results" se usan las mismas URLs que las estadísticas de carrera, así que comparten caché.
 */
async function seasonSessions(season: string, kind: 'results' | 'sprint' | 'qualifying'): Promise<Map<number, ResultRow[]>> {
    const key = kind === 'results' ? 'Results' : kind === 'sprint' ? 'SprintResults' : 'QualifyingResults';
    const byRound = new Map<number, ResultRow[]>();
    for (let offset = 0; ; offset += 100) {
        const d = await ergast(`/${season}/${kind}.json?limit=100&offset=${offset}`);
        for (const race of d.RaceTable.Races) {
            const round = Number(race.round);
            const rows = byRound.get(round) ?? [];
            rows.push(...(race[key] ?? []).map(toResultRow));
            byRound.set(round, rows);
        }
        if (offset + 100 >= Number(d.total)) break;
    }
    for (const rows of byRound.values()) rows.sort((a, b) => a.position - b.position);
    return byRound;
}

/** Resultados (carrera, sprint y clasificación) de cada ronda disputada de la temporada actual. */
export const getSeasonResults = memoize(() =>
    withFallback<Map<number, RaceWeekend>>(
        'resultados',
        async () => {
            const { season } = await rawDriverStandings();
            const [race, sprint, qualifying] = await Promise.all([
                seasonSessions(season, 'results'),
                seasonSessions(season, 'sprint').catch(() => new Map<number, ResultRow[]>()),
                seasonSessions(season, 'qualifying').catch(() => new Map<number, ResultRow[]>()),
            ]);
            const weekends = new Map<number, RaceWeekend>();
            for (const [round, rows] of race) {
                weekends.set(round, {
                    round,
                    race: rows,
                    sprint: sprint.get(round) ?? null,
                    qualifying: qualifying.get(round) ?? null,
                });
            }
            return weekends;
        },
        () => new Map(),
    ),
);
