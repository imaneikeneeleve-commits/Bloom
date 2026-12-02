// Chargement des contenus pédagogiques (fichiers JSON du dossier content/).
// Ajouter un contenu = modifier le JSON correspondant ; aucun code à changer.

let cache = null;

export async function loadContent() {
  if (cache) return cache;
  const index = await (await fetch('./content/index.json')).json();
  const out = { version: index.contentVersion };
  await Promise.all(Object.entries(index.files).map(async ([k, file]) => {
    const res = await fetch(`./content/${file}`);
    if (!res.ok) throw new Error(`Contenu introuvable : ${file}`);
    out[k] = await res.json();
  }));
  out.speakingById = Object.fromEntries(out.speaking.tasks.map((t) => [t.id, t]));
  out.writingById = Object.fromEntries(out.writing.tasks.map((t) => [t.id, t]));
  out.cardsById = Object.fromEntries(out.cards.cards.map((c) => [c.id, c]));
  out.decksById = Object.fromEntries(out.cards.decks.map((d) => [d.id, d]));
  // Chaque question de fin de chapitre devient un petit exercice oral.
  for (const ch of out.stories.chapters) {
    out.speakingById[`q-${ch.id}`] = { id: `q-${ch.id}`, skill: 'oral', kind: 'free', title: `Chapitre ${ch.n} : à vous`, prompt: ch.question, seconds: 60 };
  }
  cache = out;
  return out;
}

export const content = () => cache;
