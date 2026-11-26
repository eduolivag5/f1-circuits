/**
 * Contenido de la página de regulaciones: normativa técnica y deportiva de F1 2026.
 * Cifras según la FIA y Formula1.com (ver sources). Las aproximadas llevan "≈".
 *
 * Hay una versión completa por idioma con la misma estructura (RegContent): si a un
 * idioma le falta algo, TypeScript lo marca y la comprobación del final hace fallar la build.
 */
import type { Lang } from '../i18n/utils';

export interface KeyFigure {
  label: string;
  before: string; // 2025
  after: string; // 2026
  note?: string;
}

export interface RegSection {
  id: string;
  title: string;
  lead: string;
  points: string[];
  /** Qué se nota en pista. */
  onTrack: string;
}

export interface EngineSupplier {
  maker: string;
  note: string;
  isNew: boolean;
  /** IDs de equipo (coinciden con TEAMS). */
  teams: string[];
}

export interface RegContent {
  intro: string;
  keyFigures: KeyFigure[];
  sections: RegSection[];
  engineSuppliers: EngineSupplier[];
  sources: { label: string; url: string }[];
}

/** Reparto aproximado de la potencia máxima entre motor térmico y eléctrico. */
export const POWER_SPLIT = [
  { season: '2025', ice: 82, electric: 18 },
  { season: '2026', ice: 53, electric: 47 },
];

const SOURCE_URLS = {
  changes: 'https://www.formula1.com/en/latest/article/from-smaller-cars-to-a-bigger-budget-cap-12-rule-changes-you-need-to-know-in.56uUTFhB0z5j3iZfhC0rGP',
  terms: 'https://www.formula1.com/en/latest/article/explained-the-new-key-terms-for-formula-1s-new-for-2026-rules.3T5BU6TC9quGcIpGzoWkY0.3T5BU6TC9quGcIpGzoWkY0',
  honda: 'https://global.honda/en/F1/features/2026_Commentary/regulations/',
  williams: 'https://williamsf1.com/posts/43f4eb85-3653-4c9e-90b1-fd783e33d56f/explained-2026-formula-1-regulation-changes',
};

const ENGINE_TEAMS = {
  mercedes: ['mercedes', 'mclaren', 'williams', 'alpine'],
  ferrari: ['ferrari', 'haas', 'cadillac'],
  redbull: ['redbull', 'rb'],
  honda: ['astonmartin'],
  audi: ['audi'],
};

const es: RegContent = {
  intro:
    'En 2026 la Fórmula 1 estrena reglamento de chasis y de motor a la vez. Los coches son más pequeños y ligeros, tienen alerones móviles y casi la mitad de su potencia es eléctrica. El DRS desaparece y los adelantamientos pasan a depender de cómo cada piloto gestiona la batería.',
  keyFigures: [
    { label: 'Potencia eléctrica (MGU-K)', before: '120 kW', after: '350 kW', note: 'casi el triple' },
    { label: 'Potencia del motor térmico', before: '≈550 kW', after: '≈400 kW' },
    { label: 'MGU-H', before: 'Sí', after: 'Eliminado' },
    { label: 'Peso mínimo', before: '798 kg', after: '768 kg', note: '−30 kg' },
    { label: 'Batalla máxima', before: '3.600 mm', after: '3.400 mm', note: '−200 mm' },
    { label: 'Anchura máxima', before: '2.000 mm', after: '1.900 mm', note: '−100 mm' },
    { label: 'Carga aerodinámica', before: '—', after: '≈ −30 %' },
    { label: 'Resistencia al avance', before: '—', after: '≈ −55 %' },
    { label: 'Ayuda al adelantamiento', before: 'DRS', after: 'Modo adelantamiento' },
    { label: 'Combustible', before: 'E10', after: '100 % sostenible' },
  ],
  sections: [
    {
      id: 'unidad-potencia',
      title: 'Unidad de potencia 50/50',
      lead: 'El cambio más profundo del reglamento: la parte eléctrica pasa a aportar casi la mitad de la potencia total.',
      points: [
        'Se mantiene el V6 turbo de 1,6 litros, pero produce menos potencia: unos 400 kW frente a los ≈550 kW anteriores.',
        'El MGU-K (el motor-generador conectado al cigüeñal) sube de 120 kW a 350 kW.',
        'Desaparece el MGU-H, el generador del turbo: era caro, complejo y sin aplicación real en coches de calle.',
        'Se duplica la energía que se puede recuperar en las frenadas, hasta unos 8,5 MJ por vuelta.',
        'Las unidades de potencia tienen su propio límite de gasto, pensado para atraer a nuevos fabricantes.',
      ],
      onTrack: 'La gestión de la batería se vuelve decisiva: quien recupere y despliegue mejor la energía en cada vuelta tendrá ventaja en rectas largas.',
    },
    {
      id: 'aerodinamica-activa',
      title: 'Aerodinámica activa',
      lead: 'Los alerones delantero y trasero son móviles y cambian entre dos configuraciones durante la vuelta.',
      points: [
        'Modo curva (Corner mode): alerones en posición de máxima carga para las curvas. Es la configuración por defecto.',
        'Modo recta (Straight mode): los flaps se abren para reducir la resistencia en las rectas designadas de cada circuito.',
        'A diferencia del DRS, cualquier piloto puede usarlo en esas zonas, sin necesidad de ir a menos de un segundo de otro coche.',
        'El piloto lo activa con un botón y los alerones vuelven al modo curva automáticamente al frenar.',
        'Sustituye a los nombres provisionales "Z-mode" y "X-mode" que se usaron durante el desarrollo.',
      ],
      onTrack: 'Velocidades punta altas con menos resistencia, y coches que pierden menos carga al seguir a otro en curva.',
    },
    {
      id: 'adelantamientos',
      title: 'Modo adelantamiento y Boost',
      lead: 'Adiós al DRS. La ayuda para adelantar ahora es eléctrica, no aerodinámica.',
      points: [
        'Modo adelantamiento (Overtake mode): si un piloto está a menos de un segundo del de delante en el punto de detección, recibe energía eléctrica extra en la vuelta siguiente.',
        'El coche perseguidor puede mantener la potencia eléctrica máxima hasta velocidades más altas (≈337 km/h según la FIA), mientras la del resto se reduce progresivamente.',
        'Boost (impulso): un botón que el piloto puede usar en cualquier punto de la pista, para atacar o defenderse, con la energía que tenga disponible.',
        'Recarga (Recharge): el término oficial para la recuperación de energía en frenadas y al levantar el pie.',
      ],
      onTrack: 'Adelantar depende de la estrategia de energía: guardar batería para un ataque puede dejarte sin defensa una vuelta después.',
    },
    {
      id: 'chasis',
      title: 'Coches más pequeños y ligeros',
      lead: 'Monoplazas más cortos, estrechos y ágiles, pensados para luchar rueda con rueda en circuitos urbanos.',
      points: [
        'La batalla máxima baja 200 mm, hasta 3.400 mm.',
        'La anchura se reduce de 2.000 a 1.900 mm, y el fondo plano es unos 150 mm más estrecho.',
        'El peso mínimo baja 30 kg, hasta 768 kg, a pesar de las baterías más grandes.',
        'Menos efecto suelo: los túneles Venturi del fondo se simplifican y pierden protagonismo frente al fondo plano.',
      ],
      onTrack: 'Coches más reactivos en curvas lentas y más espacio para adelantar en trazados estrechos como Mónaco o Singapur.',
    },
    {
      id: 'neumaticos',
      title: 'Neumáticos más estrechos',
      lead: 'Pirelli mantiene las llantas de 18 pulgadas, pero con gomas más estrechas para reducir peso y resistencia.',
      points: [
        'Los neumáticos delanteros son 25 mm más estrechos.',
        'Los traseros, 30 mm más estrechos.',
        'Menos agarre mecánico, que se compensa en parte con los coches más ligeros.',
      ],
      onTrack: 'Más deslizamiento en curva y frenadas más delicadas: el control del coche vuelve a pesar más.',
    },
    {
      id: 'combustible',
      title: 'Combustible 100 % sostenible',
      lead: 'Los motores funcionan con combustible avanzado totalmente sostenible.',
      points: [
        'El combustible procede de fuentes no fósiles: captura de carbono, residuos urbanos o biomasa no alimentaria.',
        'El consumo se limita por energía (no por masa), para que cada proveedor pueda optimizar su propia mezcla.',
        'El objetivo es que la tecnología sea aplicable a los coches de calle actuales.',
      ],
      onTrack: 'No cambia la carrera de forma visible, pero sí el desarrollo de motores: cada fabricante trabaja su combustible con su socio petrolero.',
    },
    {
      id: 'seguridad',
      title: 'Más seguridad',
      lead: 'Las estructuras de protección se refuerzan a la vez que el coche adelgaza.',
      points: [
        'Estructura de impacto frontal en dos fases, para seguir protegiendo al piloto en un segundo choque.',
        'Más protección lateral frente a intrusiones en la zona del habitáculo.',
        'Arco antivuelco más resistente.',
        'Luces adicionales que indican el estado del sistema eléctrico del coche.',
      ],
      onTrack: 'Las luces de estado ayudan a comisarios y equipos a saber si un coche detenido es seguro para tocarlo.',
    },
  ],
  engineSuppliers: [
    { maker: 'Mercedes', note: 'Continúa', isNew: false, teams: ENGINE_TEAMS.mercedes },
    { maker: 'Ferrari', note: 'Continúa', isNew: false, teams: ENGINE_TEAMS.ferrari },
    { maker: 'Red Bull Ford', note: 'Nuevo', isNew: true, teams: ENGINE_TEAMS.redbull },
    { maker: 'Honda', note: 'Vuelve como fabricante oficial', isNew: true, teams: ENGINE_TEAMS.honda },
    { maker: 'Audi', note: 'Nuevo', isNew: true, teams: ENGINE_TEAMS.audi },
  ],
  sources: [
    { label: 'Formula1.com · 12 cambios de reglamento para 2026 (en inglés)', url: SOURCE_URLS.changes },
    { label: 'Formula1.com · Los nuevos términos clave de 2026 (en inglés)', url: SOURCE_URLS.terms },
    { label: 'Honda · Resumen del reglamento 2026 (en inglés)', url: SOURCE_URLS.honda },
    { label: 'Williams · Explicación de los cambios de 2026 (en inglés)', url: SOURCE_URLS.williams },
  ],
};

const en: RegContent = {
  intro:
    'In 2026 Formula 1 introduces new chassis and power unit rules at the same time. The cars are smaller and lighter, have movable wings and almost half of their power is electric. DRS is gone, and overtaking now depends on how each driver manages the battery.',
  keyFigures: [
    { label: 'Electric power (MGU-K)', before: '120 kW', after: '350 kW', note: 'almost triple' },
    { label: 'Combustion engine power', before: '≈550 kW', after: '≈400 kW' },
    { label: 'MGU-H', before: 'Yes', after: 'Removed' },
    { label: 'Minimum weight', before: '798 kg', after: '768 kg', note: '−30 kg' },
    { label: 'Maximum wheelbase', before: '3,600 mm', after: '3,400 mm', note: '−200 mm' },
    { label: 'Maximum width', before: '2,000 mm', after: '1,900 mm', note: '−100 mm' },
    { label: 'Downforce', before: '—', after: '≈ −30%' },
    { label: 'Drag', before: '—', after: '≈ −55%' },
    { label: 'Overtaking aid', before: 'DRS', after: 'Overtake mode' },
    { label: 'Fuel', before: 'E10', after: '100% sustainable' },
  ],
  sections: [
    {
      id: 'unidad-potencia',
      title: '50/50 power unit',
      lead: 'The deepest change in the rules: electric power now delivers almost half of the total output.',
      points: [
        'The 1.6-litre turbo V6 stays, but produces less power: around 400 kW versus ≈550 kW before.',
        'The MGU-K (the motor-generator connected to the crankshaft) rises from 120 kW to 350 kW.',
        'The MGU-H, the turbo generator, is gone: it was expensive, complex and had no real road-car relevance.',
        'The energy that can be recovered under braking doubles, to around 8.5 MJ per lap.',
        'Power units have their own cost cap, designed to attract new manufacturers.',
      ],
      onTrack: 'Battery management becomes decisive: whoever harvests and deploys energy best each lap will have the edge on long straights.',
    },
    {
      id: 'aerodinamica-activa',
      title: 'Active aerodynamics',
      lead: 'The front and rear wings are movable and switch between two settings during the lap.',
      points: [
        'Corner mode: the wings sit in their maximum-downforce position for the corners. This is the default setting.',
        'Straight mode: the flaps open to reduce drag on the designated straights of each circuit.',
        'Unlike DRS, every driver can use it in those zones, with no need to be within one second of another car.',
        'The driver activates it with a button, and the wings return to Corner mode automatically under braking.',
        'It replaces the provisional names "Z-mode" and "X-mode" used during development.',
      ],
      onTrack: 'High top speeds with less drag, and cars that lose less downforce when following another car through corners.',
    },
    {
      id: 'adelantamientos',
      title: 'Overtake mode and Boost',
      lead: 'Goodbye DRS. The overtaking aid is now electric, not aerodynamic.',
      points: [
        'Overtake mode: if a driver is within one second of the car ahead at the detection point, they get extra electric energy on the following lap.',
        'The chasing car can keep full electric power up to higher speeds (≈337 km/h according to the FIA), while the others see theirs taper off.',
        'Boost: a button the driver can use anywhere on track, to attack or defend, with whatever energy is available.',
        'Recharge: the official term for energy recovery under braking and lifting off.',
      ],
      onTrack: 'Overtaking depends on energy strategy: saving battery for an attack can leave you defenceless a lap later.',
    },
    {
      id: 'chasis',
      title: 'Smaller, lighter cars',
      lead: 'Shorter, narrower and nimbler cars, designed for wheel-to-wheel racing on street circuits.',
      points: [
        'The maximum wheelbase drops by 200 mm, to 3,400 mm.',
        'Width is cut from 2,000 to 1,900 mm, and the floor is around 150 mm narrower.',
        'The minimum weight drops by 30 kg, to 768 kg, despite the bigger batteries.',
        'Less ground effect: the Venturi tunnels under the floor are simplified and matter less than before.',
      ],
      onTrack: 'More responsive cars in slow corners and more room to overtake on tight tracks like Monaco or Singapore.',
    },
    {
      id: 'neumaticos',
      title: 'Narrower tyres',
      lead: 'Pirelli keeps the 18-inch wheels, but with narrower tyres to cut weight and drag.',
      points: [
        'The front tyres are 25 mm narrower.',
        'The rears are 30 mm narrower.',
        'Less mechanical grip, partly offset by the lighter cars.',
      ],
      onTrack: 'More sliding in corners and trickier braking: car control matters more again.',
    },
    {
      id: 'combustible',
      title: '100% sustainable fuel',
      lead: 'The engines run on fully sustainable advanced fuel.',
      points: [
        'The fuel comes from non-fossil sources: carbon capture, municipal waste or non-food biomass.',
        'Consumption is limited by energy (not mass), so each supplier can optimise its own blend.',
        'The goal is a technology that can be used in today\'s road cars.',
      ],
      onTrack: 'It does not visibly change the racing, but it does change engine development: each manufacturer works on its fuel with its energy partner.',
    },
    {
      id: 'seguridad',
      title: 'More safety',
      lead: 'Protective structures are strengthened even as the car slims down.',
      points: [
        'A two-stage front impact structure, to keep protecting the driver in a second impact.',
        'More side protection against intrusion around the cockpit.',
        'A stronger roll hoop.',
        'Extra lights showing the status of the car\'s electrical system.',
      ],
      onTrack: 'The status lights help marshals and teams know whether a stopped car is safe to touch.',
    },
  ],
  engineSuppliers: [
    { maker: 'Mercedes', note: 'Continuing', isNew: false, teams: ENGINE_TEAMS.mercedes },
    { maker: 'Ferrari', note: 'Continuing', isNew: false, teams: ENGINE_TEAMS.ferrari },
    { maker: 'Red Bull Ford', note: 'New', isNew: true, teams: ENGINE_TEAMS.redbull },
    { maker: 'Honda', note: 'Returns as a works manufacturer', isNew: true, teams: ENGINE_TEAMS.honda },
    { maker: 'Audi', note: 'New', isNew: true, teams: ENGINE_TEAMS.audi },
  ],
  sources: [
    { label: 'Formula1.com · 12 rule changes you need to know in 2026', url: SOURCE_URLS.changes },
    { label: 'Formula1.com · The new key terms for 2026', url: SOURCE_URLS.terms },
    { label: 'Honda · 2026 regulations overview', url: SOURCE_URLS.honda },
    { label: 'Williams · 2026 regulation changes explained', url: SOURCE_URLS.williams },
  ],
};

const CONTENT: Record<Lang, RegContent> = { es, en };

// Las secciones deben coincidir entre idiomas (mismos IDs, en el mismo orden)
const ids = (c: RegContent) => c.sections.map((s) => s.id).join(',');
if (ids(es) !== ids(en) || es.keyFigures.length !== en.keyFigures.length || es.engineSuppliers.length !== en.engineSuppliers.length) {
  throw new Error('[i18n] El contenido de regulaciones no coincide entre idiomas');
}

export const getRegulations = (lang: Lang): RegContent => CONTENT[lang];
