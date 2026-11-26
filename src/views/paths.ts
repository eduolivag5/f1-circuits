/**
 * getStaticPaths compartidos por las rutas de cada idioma (src/pages y src/pages/en).
 */
import { getAllDrivers, getCalendar, getSeasonResults, getTeams } from '../data/api';
import type { Lang } from '../i18n/utils';

/** Una página por circuito del calendario, con sus vecinos para la navegación. */
export async function circuitPaths(lang: Lang) {
  const circuits = await getCalendar(lang);
  return circuits.map((circuit, i) => ({
    params: { id: circuit.id },
    props: {
      circuit,
      total: circuits.length,
      prev: circuits[i - 1] ?? null,
      next: circuits[i + 1] ?? null,
    },
  }));
}

/** Una página por piloto de la temporada. Los datos no dependen del idioma. */
export async function driverPaths() {
  const [drivers, teams] = await Promise.all([getAllDrivers(), getTeams()]);
  const leaderPoints = Math.max(1, ...drivers.map((d) => d.points));
  return drivers.map((driver) => ({
    params: { id: driver.id },
    props: {
      driver,
      leaderPoints,
      teammate: drivers.find((d) => d.teamId === driver.teamId && d.id !== driver.id && d.onGrid) ?? null,
      team: teams[driver.teamId] ?? { id: driver.teamId, name: driver.teamId, fullName: driver.teamId, baseColor: '#888888' },
    },
  }));
}

/** Una página de resultados por cada carrera ya disputada (con resultados en la API). */
export async function resultsPaths(lang: Lang) {
  const [calendar, results, drivers] = await Promise.all([getCalendar(lang), getSeasonResults(), getAllDrivers()]);
  const done = calendar.filter((c) => results.get(c.round)?.race.length);
  const photos = Object.fromEntries(drivers.map((d) => [d.id, d.image]));
  return done.map((circuit, i) => ({
    params: { id: circuit.id },
    props: {
      circuit,
      weekend: results.get(circuit.round)!,
      total: calendar.length,
      prev: done[i - 1] ?? null,
      next: done[i + 1] ?? null,
      photos,
    },
  }));
}
