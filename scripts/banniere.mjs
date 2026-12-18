// ── banniere.mjs : bannière et boutons de contact ───────────────────────────
// À relancer à la main après une modification : node scripts/banniere.mjs
// Comme sur remicoimbra.fr, la photo se forme à partir de caractères, puis la
// vraie photo (incluse dans data/portrait.json) apparaît par-dessus.
import { writeFileSync } from 'node:fs';
import { C, Dessin, lire } from './svg.mjs';

const ecrire = (nom, d) => writeFileSync(new URL(`../assets/${nom}.svg`, import.meta.url), d.toString());

// Hasard reproductible : sans modification, le fichier généré reste identique
let graine = 7;
const hasard = () => {
  graine = (graine * 16807) % 2147483647;
  return graine / 2147483647;
};

// ── 1. Bannière ──────────────────────────────────────────────────────────────
const b = new Dessin(1200, 440, 'Rémi Coimbra, développeur web junior, BUT MMI');
b.carte(22);

const portrait = lire('./data/portrait.json');
const COTE = 340;
const X = 54;
const Y = 50;
const cl = COTE / portrait.colonnes;
const ch = COTE / portrait.lignes;
const DENSITE = '.:-~=+*cosxz#%&@'; // du plus clair au plus dense
const VAGUES = 14;

b.css =
  '@keyframes a{from{opacity:0}}@keyframes k{50%{opacity:0}}' +
  '.v{animation:a .5s ease-out backwards}.p{animation:a .9s 2s ease-in-out backwards}.k{animation:k 1.1s steps(1) 6}' +
  Array.from({ length: VAGUES }, (_, i) => `.v${i}{animation-delay:${(0.1 + i * 0.09).toFixed(2)}s}`).join('') +
  '@media (prefers-reduced-motion:reduce){.v,.p,.k{animation:none}}';

b.ajoute(
  `<rect x="${X}" y="${Y}" width="${COTE}" height="${COTE}" rx="14" fill="${C.nuit}" stroke="${C.orange}" stroke-width="1.5"/>`,
);

const vagues = Array.from({ length: VAGUES }, () => new Map());
const TAILLE = cl / 0.6 + 0.6;
for (let l = 0; l < portrait.lignes; l++) {
  for (let c = 0; c < portrait.colonnes; c++) {
    const hex = portrait.pixels[l].slice(c * 6, c * 6 + 6);
    const rvb = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16));
    const lum = (0.299 * rvb[0] + 0.587 * rvb[1] + 0.114 * rvb[2]) / 255;
    if (lum < 0.065) continue; // fond noir de la photo
    const v = Math.min(1, ((lum - 0.05) / 0.72) ** 0.7);
    const car = DENSITE[Math.min(DENSITE.length - 1, Math.floor(v * DENSITE.length))];
    // Couleur du pixel, éclaircie puis arrondie (moins de groupes, fichier plus léger)
    const teinte =
      '#' + rvb.map((x) => Math.min(15, Math.round((x * 1.25 + 34) / 17)).toString(16)).join('');
    const vague = vagues[Math.floor(hasard() * VAGUES)];
    if (!vague.has(teinte)) vague.set(teinte, []);
    vague.get(teinte).push([car, c, l]);
  }
}
const e = +(TAILLE / 1000).toFixed(5);
vagues.forEach((teintes, i) => {
  let s = '';
  for (const [teinte, cases] of teintes) {
    s += `<g fill="${teinte}">`;
    for (const [car, c, l] of cases) {
      s += `<use href="#${b.glyphe(car, 'gras')}" x="${Math.round((c * cl) / e)}" y="${-Math.round(((l + 0.8) * ch) / e)}"/>`;
    }
    s += '</g>';
  }
  b.ajoute(`<g class="v v${i}"><g transform="translate(${X} ${Y}) scale(${e} -${e})">${s}</g></g>`);
});

b.ajoute(
  `<clipPath id="cadre"><rect x="${X}" y="${Y}" width="${COTE}" height="${COTE}" rx="14"/></clipPath>`,
  `<image class="p" clip-path="url(#cadre)" x="${X}" y="${Y}" width="${COTE}" height="${COTE}" href="data:image/jpeg;base64,${portrait.photo}"/>`,
  `<rect x="${X}" y="${Y}" width="${COTE}" height="${COTE}" rx="14" fill="none" stroke="${C.orange}" stroke-width="1.5"/>`,
);

const TX = 456;
b.texte(TX, 162, 'Rémi', { taille: 112, police: 'titre' });
b.texte(TX + 6, 270, 'Coimbra', { taille: 112, police: 'titre', couleur: C.jaune, penche: true });
b.texte(TX + 2, 332, '//', { taille: 27, police: 'gras', couleur: C.orange });
b.texte(TX + 52, 332, 'Développeur web junior · BUT MMI', { taille: 27 });
b.texte(TX + 2, 382, 'remicoimbra.fr', { taille: 27, couleur: C.jaune });
b.ajoute(
  `<rect class="k" x="${TX + 2 + b.largeur('remicoimbra.fr', 27) + 6}" y="360" width="14" height="27" fill="${C.orange}"/>`,
);
ecrire('banniere', b);

// ── 2. Boutons de contact ────────────────────────────────────────────────────
for (const [nom, libelle] of [
  ['portfolio', 'Portfolio'],
  ['linkedin', 'LinkedIn'],
  ['youtube', 'YouTube'],
  ['wca', 'Speedcubing'],
]) {
  const larg = Math.round(new Dessin(0, 0, '').largeur(libelle, 16) + 72);
  const d = new Dessin(larg, 44, libelle);
  d.carte(10);
  d.texte(20, 28, '//', { taille: 16, police: 'gras', couleur: C.orange });
  d.texte(50, 28, libelle, { taille: 16 });
  ecrire(`lien-${nom}`, d);
}
