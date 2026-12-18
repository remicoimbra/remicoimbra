// ── svg.mjs : outils communs aux visuels du profil ──────────────────────────
// GitHub affiche les SVG comme des images : aucune police externe n'est chargée.
// Le texte est donc dessiné avec les tracés de data/glyphes.json (Sansation et
// JetBrains Mono, licence OFL, les polices de remicoimbra.fr).
import { readFileSync } from 'node:fs';

const lire = (f) => JSON.parse(readFileSync(new URL(f, import.meta.url), 'utf8'));
const polices = lire('./data/glyphes.json');

// Couleurs de remicoimbra.fr
export const C = {
  nuit: '#001218',
  navy: '#003049',
  orange: '#f77f00',
  jaune: '#fcbf49',
  creme: '#eae2b7',
  doux: '#b3b8a5', // crème atténuée sur navy, pour les textes secondaires
  filet: '#1d4a60', // lignes et fonds de barres
};

const echappe = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export class Dessin {
  constructor(l, h, titre) {
    Object.assign(this, { l, h, titre, corps: [], css: '', defs: new Map() });
  }

  ajoute(...s) {
    this.corps.push(...s);
    return this;
  }

  // Déclare un glyphe une seule fois et renvoie son identifiant
  glyphe(car, police) {
    const g = polices[police].g[car];
    if (!g) throw new Error(`Glyphe absent de glyphes.json : « ${car} » (${police})`);
    const id = police[0] + car.codePointAt(0).toString(36);
    if (g[1]) this.defs.set(id, g[1]);
    return g[1] ? id : null;
  }

  largeur(txt, taille, police = 'mono') {
    const p = polices[police];
    return ([...txt].reduce((s, c) => s + (p.g[c]?.[0] ?? 0), 0) * taille) / p.em;
  }

  texte(x, y, txt, { taille = 16, police = 'mono', couleur = C.creme, ancre = 'debut', penche = false } = {}) {
    const larg = this.largeur(txt, taille, police);
    if (ancre === 'fin') x -= larg;
    if (ancre === 'milieu') x -= larg / 2;
    const p = polices[police];
    const e = +(taille / p.em).toFixed(5);
    let cx = 0;
    let s = '';
    for (const c of txt) {
      const id = this.glyphe(c, police);
      if (id) s += `<use href="#${id}" x="${cx}"/>`;
      cx += p.g[c][0];
    }
    return this.ajoute(
      `<g fill="${couleur}" transform="translate(${+x.toFixed(1)} ${+y.toFixed(1)})${penche ? ' skewX(-12)' : ''} scale(${e} -${e})">${s}</g>`,
    );
  }

  // Cadre des cartes du portfolio : fond navy, filet orange
  carte(rayon = 18) {
    return this.ajoute(
      `<rect x="1" y="1" width="${this.l - 2}" height="${this.h - 2}" rx="${rayon}" fill="${C.navy}" stroke="${C.orange}" stroke-width="1.5"/>`,
    );
  }

  toString() {
    const defs = [...this.defs].map(([id, d]) => `<path id="${id}" d="${d}"/>`).join('');
    const style = this.css ? `<style>${this.css}</style>` : '';
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${this.l} ${this.h}" width="${this.l}" height="${this.h}" role="img" aria-labelledby="t"><title id="t">${echappe(this.titre)}</title>${style}<defs>${defs}</defs>${this.corps.join('')}</svg>\n`;
  }
}

export { lire };
