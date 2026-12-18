// ── stats.mjs : cartes de statistiques ──────────────────────────────────────
// Lancé chaque semaine par .github/workflows/stats.yml.
// À la main : GH_TOKEN=$(gh auth token) node scripts/stats.mjs
//
// Les dépôts sont privés : seuls des totaux sortent d'ici (commits, dépôts,
// langages, mois). Ne jamais écrire ni afficher un nom de dépôt.
import { writeFileSync } from 'node:fs';
import { C, Dessin } from './svg.mjs';

const JETON = process.env.GH_TOKEN;
if (!JETON) throw new Error('GH_TOKEN manquant');

// Langages mal détectés par GitHub
const CORRECTIONS = { Hack: 'PHP' };

// ── 1. Données ───────────────────────────────────────────────────────────────
async function graphql(query, variables = {}) {
  const r = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: { authorization: `bearer ${JETON}`, 'content-type': 'application/json', 'user-agent': 'stats-profil' },
    body: JSON.stringify({ query, variables }),
  });
  const j = await r.json();
  // Le message d'erreur peut citer un dépôt : on n'affiche que son type
  if (!r.ok || j.errors) {
    throw new Error(`GitHub HTTP ${r.status} : ${j.errors?.map((x) => x.type ?? 'erreur').join(', ') ?? ''}`);
  }
  return j.data;
}

const { viewer } = await graphql('{viewer{id login}}');

const depots = [];
for (let apres = null; ; ) {
  const { viewer: v } = await graphql(
    `query($moi:ID!,$apres:String){viewer{repositories(first:50,after:$apres,ownerAffiliations:OWNER,isFork:false){
      pageInfo{hasNextPage endCursor}
      nodes{id name primaryLanguage{name} defaultBranchRef{target{... on Commit{history(author:{id:$moi}){totalCount}}}}}}}}`,
    { moi: viewer.id, apres },
  );
  depots.push(...v.repositories.nodes);
  if (!v.repositories.pageInfo.hasNextPage) break;
  apres = v.repositories.pageInfo.endCursor;
}
const suivis = depots
  .filter((d) => d.name !== viewer.login && d.defaultBranchRef) // sans ce dépôt ni les vides
  .map((d) => ({
    id: d.id,
    langage: CORRECTIONS[d.primaryLanguage?.name] ?? d.primaryLanguage?.name,
    commits: d.defaultBranchRef.target.history.totalCount,
  }));
// Jeton expiré, trop restreint… : mieux vaut garder les anciennes cartes
if (!suivis.length) throw new Error('Aucun dépôt lisible avec ce jeton');

// Commits des 12 derniers mois, mois en cours compris
const auj = new Date();
const mois = Array.from({ length: 12 }, (_, i) => {
  const d = new Date(Date.UTC(auj.getUTCFullYear(), auj.getUTCMonth() - 11 + i, 1));
  return { cle: d.toISOString().slice(0, 7), date: d, n: 0 };
});
for (const d of suivis) {
  for (let apres = null; ; ) {
    const { node } = await graphql(
      `query($id:ID!,$moi:ID!,$depuis:GitTimestamp!,$apres:String){node(id:$id){... on Repository{defaultBranchRef{target{... on Commit{
        history(first:100,after:$apres,since:$depuis,author:{id:$moi}){pageInfo{hasNextPage endCursor} nodes{committedDate}}}}}}}}`,
      { id: d.id, moi: viewer.id, depuis: mois[0].date.toISOString(), apres },
    );
    const h = node.defaultBranchRef.target.history;
    for (const c of h.nodes) {
      const m = mois.find((x) => x.cle === c.committedDate.slice(0, 7));
      if (m) m.n++;
    }
    if (!h.pageInfo.hasNextPage) break;
    apres = h.pageInfo.endCursor;
  }
}

const total = suivis.reduce((s, d) => s + d.commits, 0);
const cumule = (valeur) => {
  const t = new Map();
  for (const d of suivis) if (d.langage) t.set(d.langage, (t.get(d.langage) ?? 0) + valeur(d));
  return [...t].filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'fr'));
};
const parDepot = cumule(() => 1);
const parCommit = cumule((d) => d.commits);

// ── 2. Dessin ────────────────────────────────────────────────────────────────
const nombre = (n) => String(n).replace(/\B(?=(\d{3})+$)/g, ' ');
const pluriel = (n, mot) => `${nombre(n)} ${mot}${n > 1 ? 's' : ''}`;
const ecrire = (nom, d) => writeFileSync(new URL(`../assets/${nom}.svg`, import.meta.url), d.toString());

function entete(d, titre) {
  d.carte();
  d.texte(32, 46, '//', { taille: 18, police: 'gras', couleur: C.orange });
  d.texte(64, 46, titre, { taille: 18, police: 'gras' });
}

// Barre à bout arrondi, posée à plat sur sa base
const colonne = (x, y, l, h) => {
  const r = Math.min(4, h);
  return `<path fill="${C.orange}" d="M${x} ${y + h}V${y + r}q0 ${-r} ${r} ${-r}H${x + l - r}q${r} 0 ${r} ${r}V${y + h}z"/>`;
};
const barre = (x, y, l, h) => {
  const r = Math.min(4, l);
  return `<path fill="${C.orange}" d="M${x} ${y}H${x + l - r}q${r} 0 ${r} ${r}V${y + h - r}q0 ${r} ${-r} ${r}H${x}z"/>`;
};

// Activité : trois totaux à gauche, commits par mois à droite
{
  const nomMois = (d) => ['janv', 'févr', 'mars', 'avr', 'mai', 'juin', 'juil', 'août', 'sept', 'oct', 'nov', 'déc'][d.getUTCMonth()];
  const d = new Dessin(
    1000,
    320,
    `Activité : ${pluriel(total, 'commit')}, ${pluriel(suivis.length, 'dépôt')}. Commits par mois : ${mois.map((m) => `${nomMois(m.date)} ${m.n}`).join(', ')}.`,
  );
  entete(d, 'Commits par mois');
  [
    [nombre(total), 'commits au total'],
    [nombre(suivis.length), 'dépôts'],
    [nombre(parDepot.length), 'langages principaux'],
  ].forEach(([n, libelle], i) => {
    d.texte(32, 112 + i * 76, n, { taille: 42, police: 'titre', couleur: C.jaune });
    d.texte(32, 136 + i * 76, libelle, { taille: 15, couleur: C.doux });
  });

  const x0 = 290;
  const x1 = 968;
  const bas = 268;
  const haut = 92;
  const max = Math.max(...mois.map((m) => m.n), 1);
  const pas = (x1 - x0) / mois.length;
  d.ajoute(`<path d="M${x0} ${bas + 0.5}H${x1}" stroke="${C.doux}" stroke-opacity=".5"/>`);
  mois.forEach((m, i) => {
    const h = Math.round((m.n / max) * (bas - haut));
    const cx = x0 + pas * (i + 0.5);
    if (h) d.ajoute(colonne(+(cx - 12).toFixed(1), bas - h, 24, h));
    if (m.n) d.texte(cx, bas - h - 9, nombre(m.n), { taille: 15, ancre: 'milieu' });
    d.texte(cx, bas + 25, nomMois(m.date), { taille: 15, couleur: C.doux, ancre: 'milieu' });
  });
  ecrire('stats-activite', d);
}

// Langages : six lignes au plus, le reste regroupé dans « Autres »
function langages(nom, titre, donnees, unite) {
  const lignes = donnees.length > 6
    ? [...donnees.slice(0, 5), ['Autres', donnees.slice(5).reduce((s, [, n]) => s + n, 0)]]
    : donnees;
  // Les deux cartes ont les mêmes langages, donc la même hauteur
  const d = new Dessin(490, 82 + lignes.length * 34, `${titre} : ${lignes.map(([l, n]) => `${l} ${pluriel(n, unite)}`).join(', ')}.`);
  entete(d, titre);
  const max = Math.max(...lignes.map(([, n]) => n));
  lignes.forEach(([langage, n], i) => {
    const y = 88 + i * 34;
    d.texte(32, y + 5, langage, { taille: 15 });
    d.ajoute(barre(150, y - 7, Math.max(3, Math.round((n / max) * 240)), 14));
    d.texte(458, y + 5, nombre(n), { taille: 15, couleur: C.creme, ancre: 'fin' });
  });
  ecrire(nom, d);
}
langages('stats-langages-depots', 'Langages par dépôt', parDepot, 'dépôt');
langages('stats-langages-commits', 'Langages par commit', parCommit, 'commit');

console.log('Cartes générées');
