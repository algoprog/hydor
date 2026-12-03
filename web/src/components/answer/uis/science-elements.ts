// The 118 elements for the periodic table UI (science-periodic.tsx): where each sits in the table, what it is, and the
// properties the table can be coloured by. Plain data with no React, checked for completeness in science-elements-test.ts.
// Sources: IUPAC/CIAAW standard atomic weights (the mass number of the longest-lived isotope in whole numbers for
// elements with no stable isotope), PubChem's periodic table (melting and boiling points, density, Pauling
// electronegativity, configurations), and the usual accounts of who found each element first.

export type Category = 'alkali' | 'alkaline' | 'transition' | 'post' | 'metalloid' | 'nonmetal' | 'halogen' | 'noble' | 'lanthanide' | 'actinide';
export type StateOfMatter = 'solid' | 'liquid' | 'gas';

export interface Element {
  z: number;
  sym: string;
  name: string;
  /** Standard atomic weight in u, or the mass number of the longest-lived isotope when none is stable. */
  mass: number;
  cat: Category;
  /** 1 to 18; null for the lanthanides and actinides (Lu and Lr are in group 3). */
  group: number | null;
  period: number;
  block: 's' | 'p' | 'd' | 'f';
  /** Electron configuration, as "[Ne]3s2 3p5". */
  config: string;
  /** At room temperature (20 °C, 1 atm); for the heaviest ones it is predicted. */
  state: StateOfMatter;
  /** Pauling electronegativity. */
  en: number | null;
  /** Melting and boiling points in kelvin. */
  mp: number | null;
  bp: number | null;
  /** In g/cm³ (gases at 0 °C and 1 atm). */
  density: number | null;
  /** The year it was first found or isolated; null for the elements known since antiquity. */
  year: number | null;
  by: string;
}

export const ELEMENTS: Element[] = [
  { z: 1, sym: 'H', name: 'Hydrogen', mass: 1.008, cat: 'nonmetal', group: 1, period: 1, block: 's', config: '1s1', state: 'gas', en: 2.2, mp: 13.81, bp: 20.28, density: 8.988e-05, year: 1766, by: 'Henry Cavendish' },
  { z: 2, sym: 'He', name: 'Helium', mass: 4.0026, cat: 'noble', group: 18, period: 1, block: 's', config: '1s2', state: 'gas', en: null, mp: 0.95, bp: 4.22, density: 0.0001785, year: 1868, by: 'Pierre Janssen and Norman Lockyer (the Sun’s spectrum); Ramsay isolated it in 1895' },
  { z: 3, sym: 'Li', name: 'Lithium', mass: 6.94, cat: 'alkali', group: 1, period: 2, block: 's', config: '[He]2s1', state: 'solid', en: 0.98, mp: 453.65, bp: 1615, density: 0.534, year: 1817, by: 'Johan August Arfwedson' },
  { z: 4, sym: 'Be', name: 'Beryllium', mass: 9.0122, cat: 'alkaline', group: 2, period: 2, block: 's', config: '[He]2s2', state: 'solid', en: 1.57, mp: 1560, bp: 2744, density: 1.85, year: 1798, by: 'Louis-Nicolas Vauquelin' },
  { z: 5, sym: 'B', name: 'Boron', mass: 10.81, cat: 'metalloid', group: 13, period: 2, block: 'p', config: '[He]2s2 2p1', state: 'solid', en: 2.04, mp: 2348, bp: 4273, density: 2.37, year: 1808, by: 'Joseph Louis Gay-Lussac, Louis Jacques Thénard and Humphry Davy' },
  { z: 6, sym: 'C', name: 'Carbon', mass: 12.011, cat: 'nonmetal', group: 14, period: 2, block: 'p', config: '[He]2s2 2p2', state: 'solid', en: 2.55, mp: 3823, bp: 4098, density: 2.267, year: null, by: '' },
  { z: 7, sym: 'N', name: 'Nitrogen', mass: 14.007, cat: 'nonmetal', group: 15, period: 2, block: 'p', config: '[He]2s2 2p3', state: 'gas', en: 3.04, mp: 63.15, bp: 77.36, density: 0.0012506, year: 1772, by: 'Daniel Rutherford' },
  { z: 8, sym: 'O', name: 'Oxygen', mass: 15.999, cat: 'nonmetal', group: 16, period: 2, block: 'p', config: '[He]2s2 2p4', state: 'gas', en: 3.44, mp: 54.36, bp: 90.2, density: 0.001429, year: 1774, by: 'Carl Wilhelm Scheele and Joseph Priestley' },
  { z: 9, sym: 'F', name: 'Fluorine', mass: 18.9984, cat: 'halogen', group: 17, period: 2, block: 'p', config: '[He]2s2 2p5', state: 'gas', en: 3.98, mp: 53.53, bp: 85.03, density: 0.001696, year: 1886, by: 'Henri Moissan (isolated it)' },
  { z: 10, sym: 'Ne', name: 'Neon', mass: 20.1798, cat: 'noble', group: 18, period: 2, block: 'p', config: '[He]2s2 2p6', state: 'gas', en: null, mp: 24.56, bp: 27.07, density: 0.0008999, year: 1898, by: 'William Ramsay and Morris Travers' },
  { z: 11, sym: 'Na', name: 'Sodium', mass: 22.9898, cat: 'alkali', group: 1, period: 3, block: 's', config: '[Ne]3s1', state: 'solid', en: 0.93, mp: 370.95, bp: 1156, density: 0.97, year: 1807, by: 'Humphry Davy' },
  { z: 12, sym: 'Mg', name: 'Magnesium', mass: 24.305, cat: 'alkaline', group: 2, period: 3, block: 's', config: '[Ne]3s2', state: 'solid', en: 1.31, mp: 923, bp: 1363, density: 1.74, year: 1808, by: 'Humphry Davy' },
  { z: 13, sym: 'Al', name: 'Aluminum', mass: 26.9815, cat: 'post', group: 13, period: 3, block: 'p', config: '[Ne]3s2 3p1', state: 'solid', en: 1.61, mp: 933.437, bp: 2792, density: 2.7, year: 1825, by: 'Hans Christian Ørsted' },
  { z: 14, sym: 'Si', name: 'Silicon', mass: 28.085, cat: 'metalloid', group: 14, period: 3, block: 'p', config: '[Ne]3s2 3p2', state: 'solid', en: 1.9, mp: 1687, bp: 3538, density: 2.3296, year: 1824, by: 'Jöns Jacob Berzelius' },
  { z: 15, sym: 'P', name: 'Phosphorus', mass: 30.9738, cat: 'nonmetal', group: 15, period: 3, block: 'p', config: '[Ne]3s2 3p3', state: 'solid', en: 2.19, mp: 317.3, bp: 553.65, density: 1.82, year: 1669, by: 'Hennig Brand' },
  { z: 16, sym: 'S', name: 'Sulfur', mass: 32.06, cat: 'nonmetal', group: 16, period: 3, block: 'p', config: '[Ne]3s2 3p4', state: 'solid', en: 2.58, mp: 388.36, bp: 717.75, density: 2.067, year: null, by: '' },
  { z: 17, sym: 'Cl', name: 'Chlorine', mass: 35.45, cat: 'halogen', group: 17, period: 3, block: 'p', config: '[Ne]3s2 3p5', state: 'gas', en: 3.16, mp: 171.65, bp: 239.11, density: 0.003214, year: 1774, by: 'Carl Wilhelm Scheele' },
  { z: 18, sym: 'Ar', name: 'Argon', mass: 39.9481, cat: 'noble', group: 18, period: 3, block: 'p', config: '[Ne]3s2 3p6', state: 'gas', en: null, mp: 83.8, bp: 87.3, density: 0.0017837, year: 1894, by: 'Lord Rayleigh and William Ramsay' },
  { z: 19, sym: 'K', name: 'Potassium', mass: 39.0983, cat: 'alkali', group: 1, period: 4, block: 's', config: '[Ar]4s1', state: 'solid', en: 0.82, mp: 336.53, bp: 1032, density: 0.89, year: 1807, by: 'Humphry Davy' },
  { z: 20, sym: 'Ca', name: 'Calcium', mass: 40.0784, cat: 'alkaline', group: 2, period: 4, block: 's', config: '[Ar]4s2', state: 'solid', en: 1, mp: 1115, bp: 1757, density: 1.54, year: 1808, by: 'Humphry Davy' },
  { z: 21, sym: 'Sc', name: 'Scandium', mass: 44.9559, cat: 'transition', group: 3, period: 4, block: 'd', config: '[Ar]4s2 3d1', state: 'solid', en: 1.36, mp: 1814, bp: 3109, density: 2.99, year: 1879, by: 'Lars Fredrik Nilson' },
  { z: 22, sym: 'Ti', name: 'Titanium', mass: 47.8671, cat: 'transition', group: 4, period: 4, block: 'd', config: '[Ar]4s2 3d2', state: 'solid', en: 1.54, mp: 1941, bp: 3560, density: 4.5, year: 1791, by: 'William Gregor' },
  { z: 23, sym: 'V', name: 'Vanadium', mass: 50.9415, cat: 'transition', group: 5, period: 4, block: 'd', config: '[Ar]4s2 3d3', state: 'solid', en: 1.63, mp: 2183, bp: 3680, density: 6, year: 1801, by: 'Andrés Manuel del Río' },
  { z: 24, sym: 'Cr', name: 'Chromium', mass: 51.9962, cat: 'transition', group: 6, period: 4, block: 'd', config: '[Ar]3d5 4s1', state: 'solid', en: 1.66, mp: 2180, bp: 2944, density: 7.15, year: 1797, by: 'Louis-Nicolas Vauquelin' },
  { z: 25, sym: 'Mn', name: 'Manganese', mass: 54.938, cat: 'transition', group: 7, period: 4, block: 'd', config: '[Ar]4s2 3d5', state: 'solid', en: 1.55, mp: 1519, bp: 2334, density: 7.3, year: 1774, by: 'Johan Gottlieb Gahn' },
  { z: 26, sym: 'Fe', name: 'Iron', mass: 55.8452, cat: 'transition', group: 8, period: 4, block: 'd', config: '[Ar]4s2 3d6', state: 'solid', en: 1.83, mp: 1811, bp: 3134, density: 7.874, year: null, by: '' },
  { z: 27, sym: 'Co', name: 'Cobalt', mass: 58.9332, cat: 'transition', group: 9, period: 4, block: 'd', config: '[Ar]4s2 3d7', state: 'solid', en: 1.88, mp: 1768, bp: 3200, density: 8.86, year: 1735, by: 'Georg Brandt' },
  { z: 28, sym: 'Ni', name: 'Nickel', mass: 58.6934, cat: 'transition', group: 10, period: 4, block: 'd', config: '[Ar]4s2 3d8', state: 'solid', en: 1.91, mp: 1728, bp: 3186, density: 8.912, year: 1751, by: 'Axel Fredrik Cronstedt' },
  { z: 29, sym: 'Cu', name: 'Copper', mass: 63.5463, cat: 'transition', group: 11, period: 4, block: 'd', config: '[Ar]4s1 3d10', state: 'solid', en: 1.9, mp: 1357.77, bp: 2835, density: 8.933, year: null, by: '' },
  { z: 30, sym: 'Zn', name: 'Zinc', mass: 65.382, cat: 'transition', group: 12, period: 4, block: 'd', config: '[Ar]4s2 3d10', state: 'solid', en: 1.65, mp: 692.68, bp: 1180, density: 7.134, year: 1746, by: 'Andreas Sigismund Marggraf' },
  { z: 31, sym: 'Ga', name: 'Gallium', mass: 69.7231, cat: 'post', group: 13, period: 4, block: 'p', config: '[Ar]4s2 3d10 4p1', state: 'solid', en: 1.81, mp: 302.91, bp: 2477, density: 5.91, year: 1875, by: 'Paul-Émile Lecoq de Boisbaudran' },
  { z: 32, sym: 'Ge', name: 'Germanium', mass: 72.6308, cat: 'metalloid', group: 14, period: 4, block: 'p', config: '[Ar]4s2 3d10 4p2', state: 'solid', en: 2.01, mp: 1211.4, bp: 3106, density: 5.323, year: 1886, by: 'Clemens Winkler' },
  { z: 33, sym: 'As', name: 'Arsenic', mass: 74.9216, cat: 'metalloid', group: 15, period: 4, block: 'p', config: '[Ar]4s2 3d10 4p3', state: 'solid', en: 2.18, mp: 1090, bp: 887, density: 5.776, year: 1250, by: 'Albertus Magnus' },
  { z: 34, sym: 'Se', name: 'Selenium', mass: 78.9718, cat: 'nonmetal', group: 16, period: 4, block: 'p', config: '[Ar]4s2 3d10 4p4', state: 'solid', en: 2.55, mp: 493.65, bp: 958, density: 4.809, year: 1817, by: 'Jöns Jacob Berzelius' },
  { z: 35, sym: 'Br', name: 'Bromine', mass: 79.904, cat: 'halogen', group: 17, period: 4, block: 'p', config: '[Ar]4s2 3d10 4p5', state: 'liquid', en: 2.96, mp: 265.95, bp: 331.95, density: 3.11, year: 1826, by: 'Antoine Jérôme Balard' },
  { z: 36, sym: 'Kr', name: 'Krypton', mass: 83.7982, cat: 'noble', group: 18, period: 4, block: 'p', config: '[Ar]4s2 3d10 4p6', state: 'gas', en: 3, mp: 115.79, bp: 119.93, density: 0.003733, year: 1898, by: 'William Ramsay and Morris Travers' },
  { z: 37, sym: 'Rb', name: 'Rubidium', mass: 85.4678, cat: 'alkali', group: 1, period: 5, block: 's', config: '[Kr]5s1', state: 'solid', en: 0.82, mp: 312.46, bp: 961, density: 1.53, year: 1861, by: 'Robert Bunsen and Gustav Kirchhoff' },
  { z: 38, sym: 'Sr', name: 'Strontium', mass: 87.621, cat: 'alkaline', group: 2, period: 5, block: 's', config: '[Kr]5s2', state: 'solid', en: 0.95, mp: 1050, bp: 1655, density: 2.64, year: 1790, by: 'Adair Crawford' },
  { z: 39, sym: 'Y', name: 'Yttrium', mass: 88.9058, cat: 'transition', group: 3, period: 5, block: 'd', config: '[Kr]5s2 4d1', state: 'solid', en: 1.22, mp: 1795, bp: 3618, density: 4.47, year: 1794, by: 'Johan Gadolin' },
  { z: 40, sym: 'Zr', name: 'Zirconium', mass: 91.2242, cat: 'transition', group: 4, period: 5, block: 'd', config: '[Kr]5s2 4d2', state: 'solid', en: 1.33, mp: 2128, bp: 4682, density: 6.52, year: 1789, by: 'Martin Heinrich Klaproth' },
  { z: 41, sym: 'Nb', name: 'Niobium', mass: 92.9064, cat: 'transition', group: 5, period: 5, block: 'd', config: '[Kr]5s1 4d4', state: 'solid', en: 1.6, mp: 2750, bp: 5017, density: 8.57, year: 1801, by: 'Charles Hatchett' },
  { z: 42, sym: 'Mo', name: 'Molybdenum', mass: 95.951, cat: 'transition', group: 6, period: 5, block: 'd', config: '[Kr]5s1 4d5', state: 'solid', en: 2.16, mp: 2896, bp: 4912, density: 10.2, year: 1778, by: 'Carl Wilhelm Scheele' },
  { z: 43, sym: 'Tc', name: 'Technetium', mass: 98, cat: 'transition', group: 7, period: 5, block: 'd', config: '[Kr]5s2 4d5', state: 'solid', en: 1.9, mp: 2430, bp: 4538, density: 11, year: 1937, by: 'Carlo Perrier and Emilio Segrè' },
  { z: 44, sym: 'Ru', name: 'Ruthenium', mass: 101.072, cat: 'transition', group: 8, period: 5, block: 'd', config: '[Kr]5s1 4d7', state: 'solid', en: 2.2, mp: 2607, bp: 4423, density: 12.1, year: 1844, by: 'Karl Ernst Claus' },
  { z: 45, sym: 'Rh', name: 'Rhodium', mass: 102.9055, cat: 'transition', group: 9, period: 5, block: 'd', config: '[Kr]5s1 4d8', state: 'solid', en: 2.28, mp: 2237, bp: 3968, density: 12.4, year: 1803, by: 'William Hyde Wollaston' },
  { z: 46, sym: 'Pd', name: 'Palladium', mass: 106.421, cat: 'transition', group: 10, period: 5, block: 'd', config: '[Kr]4d10', state: 'solid', en: 2.2, mp: 1828.05, bp: 3236, density: 12, year: 1803, by: 'William Hyde Wollaston' },
  { z: 47, sym: 'Ag', name: 'Silver', mass: 107.8682, cat: 'transition', group: 11, period: 5, block: 'd', config: '[Kr]5s1 4d10', state: 'solid', en: 1.93, mp: 1234.93, bp: 2435, density: 10.501, year: null, by: '' },
  { z: 48, sym: 'Cd', name: 'Cadmium', mass: 112.4144, cat: 'transition', group: 12, period: 5, block: 'd', config: '[Kr]5s2 4d10', state: 'solid', en: 1.69, mp: 594.22, bp: 1040, density: 8.69, year: 1817, by: 'Friedrich Stromeyer' },
  { z: 49, sym: 'In', name: 'Indium', mass: 114.8181, cat: 'post', group: 13, period: 5, block: 'p', config: '[Kr]5s2 4d10 5p1', state: 'solid', en: 1.78, mp: 429.75, bp: 2345, density: 7.31, year: 1863, by: 'Ferdinand Reich and Hieronymus Theodor Richter' },
  { z: 50, sym: 'Sn', name: 'Tin', mass: 118.7107, cat: 'post', group: 14, period: 5, block: 'p', config: '[Kr]5s2 4d10 5p2', state: 'solid', en: 1.96, mp: 505.08, bp: 2875, density: 7.287, year: null, by: '' },
  { z: 51, sym: 'Sb', name: 'Antimony', mass: 121.7601, cat: 'metalloid', group: 15, period: 5, block: 'p', config: '[Kr]5s2 4d10 5p3', state: 'solid', en: 2.05, mp: 903.78, bp: 1860, density: 6.685, year: null, by: '' },
  { z: 52, sym: 'Te', name: 'Tellurium', mass: 127.603, cat: 'metalloid', group: 16, period: 5, block: 'p', config: '[Kr]5s2 4d10 5p4', state: 'solid', en: 2.1, mp: 722.66, bp: 1261, density: 6.232, year: 1782, by: 'Franz-Joseph Müller von Reichenstein' },
  { z: 53, sym: 'I', name: 'Iodine', mass: 126.9045, cat: 'halogen', group: 17, period: 5, block: 'p', config: '[Kr]5s2 4d10 5p5', state: 'solid', en: 2.66, mp: 386.85, bp: 457.55, density: 4.93, year: 1811, by: 'Bernard Courtois' },
  { z: 54, sym: 'Xe', name: 'Xenon', mass: 131.2936, cat: 'noble', group: 18, period: 5, block: 'p', config: '[Kr]5s2 4d10 5p6', state: 'gas', en: 2.6, mp: 161.36, bp: 165.03, density: 0.005887, year: 1898, by: 'William Ramsay and Morris Travers' },
  { z: 55, sym: 'Cs', name: 'Cesium', mass: 132.9055, cat: 'alkali', group: 1, period: 6, block: 's', config: '[Xe]6s1', state: 'solid', en: 0.79, mp: 301.59, bp: 944, density: 1.93, year: 1860, by: 'Robert Bunsen and Gustav Kirchhoff' },
  { z: 56, sym: 'Ba', name: 'Barium', mass: 137.3277, cat: 'alkaline', group: 2, period: 6, block: 's', config: '[Xe]6s2', state: 'solid', en: 0.89, mp: 1000, bp: 2170, density: 3.62, year: 1808, by: 'Humphry Davy' },
  { z: 57, sym: 'La', name: 'Lanthanum', mass: 138.9055, cat: 'lanthanide', group: null, period: 6, block: 'f', config: '[Xe]6s2 5d1', state: 'solid', en: 1.1, mp: 1191, bp: 3737, density: 6.15, year: 1839, by: 'Carl Gustaf Mosander' },
  { z: 58, sym: 'Ce', name: 'Cerium', mass: 140.1161, cat: 'lanthanide', group: null, period: 6, block: 'f', config: '[Xe]6s2 4f1 5d1', state: 'solid', en: 1.12, mp: 1071, bp: 3697, density: 6.77, year: 1803, by: 'Jöns Jacob Berzelius, Wilhelm Hisinger and Martin Heinrich Klaproth' },
  { z: 59, sym: 'Pr', name: 'Praseodymium', mass: 140.9077, cat: 'lanthanide', group: null, period: 6, block: 'f', config: '[Xe]6s2 4f3', state: 'solid', en: 1.13, mp: 1204, bp: 3793, density: 6.77, year: 1885, by: 'Carl Auer von Welsbach' },
  { z: 60, sym: 'Nd', name: 'Neodymium', mass: 144.2423, cat: 'lanthanide', group: null, period: 6, block: 'f', config: '[Xe]6s2 4f4', state: 'solid', en: 1.14, mp: 1294, bp: 3347, density: 7.01, year: 1885, by: 'Carl Auer von Welsbach' },
  { z: 61, sym: 'Pm', name: 'Promethium', mass: 145, cat: 'lanthanide', group: null, period: 6, block: 'f', config: '[Xe]6s2 4f5', state: 'solid', en: null, mp: 1315, bp: 3273, density: 7.26, year: 1945, by: 'Jacob Marinsky, Lawrence Glendenin and Charles Coryell' },
  { z: 62, sym: 'Sm', name: 'Samarium', mass: 150.362, cat: 'lanthanide', group: null, period: 6, block: 'f', config: '[Xe]6s2 4f6', state: 'solid', en: 1.17, mp: 1347, bp: 2067, density: 7.52, year: 1879, by: 'Paul-Émile Lecoq de Boisbaudran' },
  { z: 63, sym: 'Eu', name: 'Europium', mass: 151.9641, cat: 'lanthanide', group: null, period: 6, block: 'f', config: '[Xe]6s2 4f7', state: 'solid', en: null, mp: 1095, bp: 1802, density: 5.24, year: 1901, by: 'Eugène-Anatole Demarçay' },
  { z: 64, sym: 'Gd', name: 'Gadolinium', mass: 157.253, cat: 'lanthanide', group: null, period: 6, block: 'f', config: '[Xe]6s2 4f7 5d1', state: 'solid', en: 1.2, mp: 1586, bp: 3546, density: 7.9, year: 1880, by: 'Jean Charles Galissard de Marignac' },
  { z: 65, sym: 'Tb', name: 'Terbium', mass: 158.9254, cat: 'lanthanide', group: null, period: 6, block: 'f', config: '[Xe]6s2 4f9', state: 'solid', en: null, mp: 1629, bp: 3503, density: 8.23, year: 1843, by: 'Carl Gustaf Mosander' },
  { z: 66, sym: 'Dy', name: 'Dysprosium', mass: 162.5001, cat: 'lanthanide', group: null, period: 6, block: 'f', config: '[Xe]6s2 4f10', state: 'solid', en: 1.22, mp: 1685, bp: 2840, density: 8.55, year: 1886, by: 'Paul-Émile Lecoq de Boisbaudran' },
  { z: 67, sym: 'Ho', name: 'Holmium', mass: 164.9303, cat: 'lanthanide', group: null, period: 6, block: 'f', config: '[Xe]6s2 4f11', state: 'solid', en: 1.23, mp: 1747, bp: 2973, density: 8.8, year: 1878, by: 'Marc Delafontaine and Jacques-Louis Soret' },
  { z: 68, sym: 'Er', name: 'Erbium', mass: 167.2593, cat: 'lanthanide', group: null, period: 6, block: 'f', config: '[Xe]6s2 4f12', state: 'solid', en: 1.24, mp: 1802, bp: 3141, density: 9.07, year: 1843, by: 'Carl Gustaf Mosander' },
  { z: 69, sym: 'Tm', name: 'Thulium', mass: 168.9342, cat: 'lanthanide', group: null, period: 6, block: 'f', config: '[Xe]6s2 4f13', state: 'solid', en: 1.25, mp: 1818, bp: 2223, density: 9.32, year: 1879, by: 'Per Teodor Cleve' },
  { z: 70, sym: 'Yb', name: 'Ytterbium', mass: 173.0451, cat: 'lanthanide', group: null, period: 6, block: 'f', config: '[Xe]6s2 4f14', state: 'solid', en: null, mp: 1092, bp: 1469, density: 6.9, year: 1878, by: 'Jean Charles Galissard de Marignac' },
  { z: 71, sym: 'Lu', name: 'Lutetium', mass: 174.9668, cat: 'lanthanide', group: 3, period: 6, block: 'd', config: '[Xe]6s2 4f14 5d1', state: 'solid', en: 1.27, mp: 1936, bp: 3675, density: 9.84, year: 1907, by: 'Georges Urbain' },
  { z: 72, sym: 'Hf', name: 'Hafnium', mass: 178.492, cat: 'transition', group: 4, period: 6, block: 'd', config: '[Xe]6s2 4f14 5d2', state: 'solid', en: 1.3, mp: 2506, bp: 4876, density: 13.3, year: 1923, by: 'Dirk Coster and George de Hevesy' },
  { z: 73, sym: 'Ta', name: 'Tantalum', mass: 180.9479, cat: 'transition', group: 5, period: 6, block: 'd', config: '[Xe]6s2 4f14 5d3', state: 'solid', en: 1.5, mp: 3290, bp: 5731, density: 16.4, year: 1802, by: 'Anders Gustaf Ekeberg' },
  { z: 74, sym: 'W', name: 'Tungsten', mass: 183.841, cat: 'transition', group: 6, period: 6, block: 'd', config: '[Xe]6s2 4f14 5d4', state: 'solid', en: 2.36, mp: 3695, bp: 5828, density: 19.3, year: 1783, by: 'Juan José and Fausto Elhuyar' },
  { z: 75, sym: 'Re', name: 'Rhenium', mass: 186.2071, cat: 'transition', group: 7, period: 6, block: 'd', config: '[Xe]6s2 4f14 5d5', state: 'solid', en: 1.9, mp: 3459, bp: 5869, density: 20.8, year: 1925, by: 'Walter Noddack, Ida Tacke and Otto Berg' },
  { z: 76, sym: 'Os', name: 'Osmium', mass: 190.233, cat: 'transition', group: 8, period: 6, block: 'd', config: '[Xe]6s2 4f14 5d6', state: 'solid', en: 2.2, mp: 3306, bp: 5285, density: 22.57, year: 1803, by: 'Smithson Tennant' },
  { z: 77, sym: 'Ir', name: 'Iridium', mass: 192.2173, cat: 'transition', group: 9, period: 6, block: 'd', config: '[Xe]6s2 4f14 5d7', state: 'solid', en: 2.2, mp: 2719, bp: 4701, density: 22.42, year: 1803, by: 'Smithson Tennant' },
  { z: 78, sym: 'Pt', name: 'Platinum', mass: 195.0849, cat: 'transition', group: 10, period: 6, block: 'd', config: '[Xe]6s1 4f14 5d9', state: 'solid', en: 2.28, mp: 2041.55, bp: 4098, density: 21.46, year: 1735, by: 'Antonio de Ulloa' },
  { z: 79, sym: 'Au', name: 'Gold', mass: 196.9666, cat: 'transition', group: 11, period: 6, block: 'd', config: '[Xe]6s1 4f14 5d10', state: 'solid', en: 2.54, mp: 1337.33, bp: 3129, density: 19.282, year: null, by: '' },
  { z: 80, sym: 'Hg', name: 'Mercury', mass: 200.5923, cat: 'transition', group: 12, period: 6, block: 'd', config: '[Xe]6s2 4f14 5d10', state: 'liquid', en: 2, mp: 234.32, bp: 629.88, density: 13.5336, year: null, by: '' },
  { z: 81, sym: 'Tl', name: 'Thallium', mass: 204.38, cat: 'post', group: 13, period: 6, block: 'p', config: '[Xe]6s2 4f14 5d10 6p1', state: 'solid', en: 1.62, mp: 577, bp: 1746, density: 11.8, year: 1861, by: 'William Crookes' },
  { z: 82, sym: 'Pb', name: 'Lead', mass: 207.21, cat: 'post', group: 14, period: 6, block: 'p', config: '[Xe]6s2 4f14 5d10 6p2', state: 'solid', en: 2.33, mp: 600.61, bp: 2022, density: 11.342, year: null, by: '' },
  { z: 83, sym: 'Bi', name: 'Bismuth', mass: 208.9804, cat: 'post', group: 15, period: 6, block: 'p', config: '[Xe]6s2 4f14 5d10 6p3', state: 'solid', en: 2.02, mp: 544.55, bp: 1837, density: 9.807, year: 1753, by: 'Claude François Geoffroy' },
  { z: 84, sym: 'Po', name: 'Polonium', mass: 209, cat: 'metalloid', group: 16, period: 6, block: 'p', config: '[Xe]6s2 4f14 5d10 6p4', state: 'solid', en: 2, mp: 527, bp: 1235, density: 9.32, year: 1898, by: 'Marie and Pierre Curie' },
  { z: 85, sym: 'At', name: 'Astatine', mass: 210, cat: 'halogen', group: 17, period: 6, block: 'p', config: '[Xe]6s2 4f14 5d10 6p5', state: 'solid', en: 2.2, mp: 575, bp: null, density: 7, year: 1940, by: 'Dale Corson, Kenneth MacKenzie and Emilio Segrè' },
  { z: 86, sym: 'Rn', name: 'Radon', mass: 222, cat: 'noble', group: 18, period: 6, block: 'p', config: '[Xe]6s2 4f14 5d10 6p6', state: 'gas', en: null, mp: 202, bp: 211.45, density: 0.00973, year: 1900, by: 'Friedrich Ernst Dorn' },
  { z: 87, sym: 'Fr', name: 'Francium', mass: 223, cat: 'alkali', group: 1, period: 7, block: 's', config: '[Rn]7s1', state: 'solid', en: 0.7, mp: 300, bp: null, density: null, year: 1939, by: 'Marguerite Perey' },
  { z: 88, sym: 'Ra', name: 'Radium', mass: 226, cat: 'alkaline', group: 2, period: 7, block: 's', config: '[Rn]7s2', state: 'solid', en: 0.9, mp: 973, bp: 1413, density: 5, year: 1898, by: 'Marie and Pierre Curie' },
  { z: 89, sym: 'Ac', name: 'Actinium', mass: 227, cat: 'actinide', group: null, period: 7, block: 'f', config: '[Rn]7s2 6d1', state: 'solid', en: 1.1, mp: 1324, bp: 3471, density: 10.07, year: 1899, by: 'André-Louis Debierne' },
  { z: 90, sym: 'Th', name: 'Thorium', mass: 232.0377, cat: 'actinide', group: null, period: 7, block: 'f', config: '[Rn]7s2 6d2', state: 'solid', en: 1.3, mp: 2023, bp: 5061, density: 11.72, year: 1828, by: 'Jöns Jacob Berzelius' },
  { z: 91, sym: 'Pa', name: 'Protactinium', mass: 231.0359, cat: 'actinide', group: null, period: 7, block: 'f', config: '[Rn]7s2 5f2 6d1', state: 'solid', en: 1.5, mp: 1845, bp: null, density: 15.37, year: 1913, by: 'Kasimir Fajans and Oswald Göhring' },
  { z: 92, sym: 'U', name: 'Uranium', mass: 238.0289, cat: 'actinide', group: null, period: 7, block: 'f', config: '[Rn]7s2 5f3 6d1', state: 'solid', en: 1.38, mp: 1408, bp: 4404, density: 18.95, year: 1789, by: 'Martin Heinrich Klaproth' },
  { z: 93, sym: 'Np', name: 'Neptunium', mass: 237, cat: 'actinide', group: null, period: 7, block: 'f', config: '[Rn]7s2 5f4 6d1', state: 'solid', en: 1.36, mp: 917, bp: 4175, density: 20.25, year: 1940, by: 'Edwin McMillan and Philip Abelson' },
  { z: 94, sym: 'Pu', name: 'Plutonium', mass: 244, cat: 'actinide', group: null, period: 7, block: 'f', config: '[Rn]7s2 5f6', state: 'solid', en: 1.28, mp: 913, bp: 3501, density: 19.84, year: 1940, by: 'Glenn Seaborg and colleagues, Berkeley' },
  { z: 95, sym: 'Am', name: 'Americium', mass: 243, cat: 'actinide', group: null, period: 7, block: 'f', config: '[Rn]7s2 5f7', state: 'solid', en: 1.3, mp: 1449, bp: 2284, density: 13.69, year: 1944, by: 'Glenn Seaborg and colleagues, Chicago' },
  { z: 96, sym: 'Cm', name: 'Curium', mass: 247, cat: 'actinide', group: null, period: 7, block: 'f', config: '[Rn]7s2 5f7 6d1', state: 'solid', en: 1.3, mp: 1618, bp: 3400, density: 13.51, year: 1944, by: 'Glenn Seaborg and colleagues, Berkeley' },
  { z: 97, sym: 'Bk', name: 'Berkelium', mass: 247, cat: 'actinide', group: null, period: 7, block: 'f', config: '[Rn]7s2 5f9', state: 'solid', en: 1.3, mp: 1323, bp: null, density: 14, year: 1949, by: 'Berkeley Lab (Thompson, Ghiorso, Seaborg)' },
  { z: 98, sym: 'Cf', name: 'Californium', mass: 251, cat: 'actinide', group: null, period: 7, block: 'f', config: '[Rn]7s2 5f10', state: 'solid', en: 1.3, mp: 1173, bp: null, density: null, year: 1950, by: 'Berkeley Lab (Thompson, Street, Ghiorso, Seaborg)' },
  { z: 99, sym: 'Es', name: 'Einsteinium', mass: 252, cat: 'actinide', group: null, period: 7, block: 'f', config: '[Rn]7s2 5f11', state: 'solid', en: 1.3, mp: 1133, bp: null, density: null, year: 1952, by: 'Albert Ghiorso and colleagues, Berkeley' },
  { z: 100, sym: 'Fm', name: 'Fermium', mass: 257, cat: 'actinide', group: null, period: 7, block: 'f', config: '[Rn]5f12 7s2', state: 'solid', en: 1.3, mp: 1800, bp: null, density: null, year: 1952, by: 'Albert Ghiorso and colleagues, Berkeley' },
  { z: 101, sym: 'Md', name: 'Mendelevium', mass: 258, cat: 'actinide', group: null, period: 7, block: 'f', config: '[Rn]7s2 5f13', state: 'solid', en: 1.3, mp: 1100, bp: null, density: null, year: 1955, by: 'Albert Ghiorso, Glenn Seaborg and colleagues, Berkeley' },
  { z: 102, sym: 'No', name: 'Nobelium', mass: 259, cat: 'actinide', group: null, period: 7, block: 'f', config: '[Rn]7s2 5f14', state: 'solid', en: 1.3, mp: 1100, bp: null, density: null, year: 1966, by: 'Joint Institute for Nuclear Research, Dubna' },
  { z: 103, sym: 'Lr', name: 'Lawrencium', mass: 266, cat: 'actinide', group: 3, period: 7, block: 'd', config: '[Rn]7s2 5f14 6d1', state: 'solid', en: 1.3, mp: 1900, bp: null, density: null, year: 1961, by: 'Albert Ghiorso and colleagues, Berkeley' },
  { z: 104, sym: 'Rf', name: 'Rutherfordium', mass: 267, cat: 'transition', group: 4, period: 7, block: 'd', config: '[Rn]7s2 5f14 6d2', state: 'solid', en: null, mp: null, bp: null, density: null, year: 1964, by: 'Joint Institute for Nuclear Research, Dubna (and Berkeley, 1969)' },
  { z: 105, sym: 'Db', name: 'Dubnium', mass: 268, cat: 'transition', group: 5, period: 7, block: 'd', config: '[Rn]7s2 5f14 6d3', state: 'solid', en: null, mp: null, bp: null, density: null, year: 1967, by: 'Joint Institute for Nuclear Research, Dubna (and Berkeley, 1970)' },
  { z: 106, sym: 'Sg', name: 'Seaborgium', mass: 269, cat: 'transition', group: 6, period: 7, block: 'd', config: '[Rn]7s2 5f14 6d4', state: 'solid', en: null, mp: null, bp: null, density: null, year: 1974, by: 'Berkeley Lab (and Dubna)' },
  { z: 107, sym: 'Bh', name: 'Bohrium', mass: 270, cat: 'transition', group: 7, period: 7, block: 'd', config: '[Rn]7s2 5f14 6d5', state: 'solid', en: null, mp: null, bp: null, density: null, year: 1981, by: 'GSI, Darmstadt (Peter Armbruster, Gottfried Münzenberg)' },
  { z: 108, sym: 'Hs', name: 'Hassium', mass: 269, cat: 'transition', group: 8, period: 7, block: 'd', config: '[Rn]7s2 5f14 6d6', state: 'solid', en: null, mp: null, bp: null, density: null, year: 1984, by: 'GSI, Darmstadt' },
  { z: 109, sym: 'Mt', name: 'Meitnerium', mass: 278, cat: 'transition', group: 9, period: 7, block: 'd', config: '[Rn]7s2 5f14 6d7', state: 'solid', en: null, mp: null, bp: null, density: null, year: 1982, by: 'GSI, Darmstadt' },
  { z: 110, sym: 'Ds', name: 'Darmstadtium', mass: 281, cat: 'transition', group: 10, period: 7, block: 'd', config: '[Rn]7s2 5f14 6d8', state: 'solid', en: null, mp: null, bp: null, density: null, year: 1994, by: 'GSI, Darmstadt' },
  { z: 111, sym: 'Rg', name: 'Roentgenium', mass: 282, cat: 'transition', group: 11, period: 7, block: 'd', config: '[Rn]7s2 5f14 6d9', state: 'solid', en: null, mp: null, bp: null, density: null, year: 1994, by: 'GSI, Darmstadt' },
  { z: 112, sym: 'Cn', name: 'Copernicium', mass: 285, cat: 'transition', group: 12, period: 7, block: 'd', config: '[Rn]7s2 5f14 6d10', state: 'solid', en: null, mp: null, bp: null, density: null, year: 1996, by: 'GSI, Darmstadt' },
  { z: 113, sym: 'Nh', name: 'Nihonium', mass: 286, cat: 'post', group: 13, period: 7, block: 'p', config: '[Rn]5f14 6d10 7s2 7p1', state: 'solid', en: null, mp: null, bp: null, density: null, year: 2004, by: 'RIKEN, Japan' },
  { z: 114, sym: 'Fl', name: 'Flerovium', mass: 289, cat: 'post', group: 14, period: 7, block: 'p', config: '[Rn]7s2 7p2 5f14 6d10', state: 'solid', en: null, mp: null, bp: null, density: null, year: 1998, by: 'Joint Institute for Nuclear Research, Dubna' },
  { z: 115, sym: 'Mc', name: 'Moscovium', mass: 289, cat: 'post', group: 15, period: 7, block: 'p', config: '[Rn]7s2 7p3 5f14 6d10', state: 'solid', en: null, mp: null, bp: null, density: null, year: 2003, by: 'Dubna with Livermore' },
  { z: 116, sym: 'Lv', name: 'Livermorium', mass: 293, cat: 'post', group: 16, period: 7, block: 'p', config: '[Rn]7s2 7p4 5f14 6d10', state: 'solid', en: null, mp: null, bp: null, density: null, year: 2000, by: 'Dubna with Livermore' },
  { z: 117, sym: 'Ts', name: 'Tennessine', mass: 294, cat: 'halogen', group: 17, period: 7, block: 'p', config: '[Rn]7s2 7p5 5f14 6d10', state: 'solid', en: null, mp: null, bp: null, density: null, year: 2010, by: 'Dubna, Oak Ridge, Vanderbilt and Livermore' },
  { z: 118, sym: 'Og', name: 'Oganesson', mass: 294, cat: 'noble', group: 18, period: 7, block: 'p', config: '[Rn]7s2 7p6 5f14 6d10', state: 'gas', en: null, mp: null, bp: null, density: null, year: 2006, by: 'Dubna with Livermore' },
];

export const BY_SYMBOL = new Map(ELEMENTS.map((e) => [e.sym.toLowerCase(), e]));
export const BY_NAME = new Map(ELEMENTS.map((e) => [e.name.toLowerCase(), e]));

/** An element as agents write it: its symbol ("Fe"), name ("iron") or atomic number (26, "26"). */
export function findElement(v: unknown): Element | undefined {
  if (typeof v === 'number') return ELEMENTS[v - 1];
  const s = String(v ?? '').trim().toLowerCase();
  if (!s) return undefined;
  if (/^\d{1,3}$/.test(s)) return ELEMENTS[Number(s) - 1];
  // Common alternative spellings.
  const alias: Record<string, string> = { aluminium: 'aluminum', caesium: 'cesium', sulphur: 'sulfur', wolfram: 'tungsten' };
  return BY_SYMBOL.get(s) ?? BY_NAME.get(alias[s] ?? s);
}

/** Where an element sits in the table drawn 18 columns wide: the f-block's two rows below, after a gap. */
export function cellOf(e: Element): { row: number; col: number } {
  if (e.z >= 57 && e.z <= 71) return { row: 8, col: 2 + (e.z - 57) };
  if (e.z >= 89 && e.z <= 103) return { row: 9, col: 2 + (e.z - 89) };
  return { row: e.period - 1, col: (e.group ?? 1) - 1 };
}

export type Property = 'category' | 'mass' | 'en' | 'mp' | 'bp' | 'density' | 'year' | 'state';

/** The value of a property for an element (null when it is not known). */
export function valueOf(e: Element, p: Property): number | null {
  switch (p) {
    case 'mass':
      return e.mass;
    case 'en':
      return e.en;
    case 'mp':
      return e.mp;
    case 'bp':
      return e.bp;
    case 'density':
      return e.density;
    case 'year':
      return e.year;
    default:
      return null;
  }
}

/** Properties that are spread over orders of magnitude and are coloured on a log scale. */
export const LOG: Property[] = ['density'];

/** Where a value falls on the property's scale, 0 to 1 (log for density), or null without one. */
export function position(p: Property, v: number | null, list: Element[] = ELEMENTS): number | null {
  if (v === null || !Number.isFinite(v)) return null;
  const vals = list.map((e) => valueOf(e, p)).filter((x): x is number => x !== null && (!LOG.includes(p) || x > 0));
  if (!vals.length) return null;
  let lo = Math.min(...vals);
  let hi = Math.max(...vals);
  let x = v;
  if (LOG.includes(p)) {
    if (v <= 0) return null;
    lo = Math.log10(lo);
    hi = Math.log10(hi);
    x = Math.log10(v);
  }
  return hi > lo ? Math.max(0, Math.min(1, (x - lo) / (hi - lo))) : 0.5;
}

/** The elements with a value for a property, lowest first. */
export function sortedBy(p: Property): Element[] {
  return ELEMENTS.filter((e) => valueOf(e, p) !== null).sort((a, b) => (valueOf(a, p) as number) - (valueOf(b, p) as number));
}
