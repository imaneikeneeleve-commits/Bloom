// Vérificateur local (niveau 2) : repère des erreurs fréquentes chez les francophones.
// Il fonctionne hors connexion mais ne remplace pas une vraie correction : il ne voit que
// des motifs précis. Ajouter une règle = ajouter une ligne dans RULES.

const RULES = [
  { re: /\b(have|has|had)\s+did\b/gi, msg: 'have + participe passé : « have done », ou simplement « did ».' },
  { re: /\bsince\s+(\d+|one|two|three|four|five|six|several|many)\s+(years?|months?|weeks?|days?)\b/gi, msg: 'Durée : « for three years » (since + point de départ : since 2023).' },
  { re: /\binformations\b/gi, msg: '« information » est indénombrable : pas de s.' },
  { re: /\bresearches\b/gi, msg: '« research » est en général indénombrable : « my research ».' },
  { re: /\badvices\b/gi, msg: '« advice » est indénombrable : « some advice ».' },
  { re: /\bdepends?\s+of\b/gi, msg: '« depend on », pas « depend of ».' },
  { re: /\bdiscuss(ed|es|ing)?\s+about\b/gi, msg: '« discuss » sans « about » : « we discussed trust ».' },
  { re: /\b(i|we|they|you)\s+(am|are)\s+agree\b/gi, msg: '« agree » est un verbe : « I agree ».' },
  { re: /\bexplain\s+(me|us|him|her|them)\b/gi, msg: '« explain something to someone » : « explain it to me ».' },
  { re: /\bin the other hand\b/gi, msg: '« on the other hand ».' },
  { re: /\bi'?m\s+(phd|doctoral)\s+student\b/gi, msg: 'Article : « I\'m a PhD student ».' },
  { re: /\b(the)\s+(trust|cooperation|research|security)\s+(is|are|has|remains)\b/gi, msg: 'Nom abstrait général : souvent sans « the » (« Trust is… »).' },
  { re: /\bpeoples\b/gi, msg: '« people » est déjà pluriel.' },
  { re: /\bactually\b/gi, msg: 'Attention : « actually » = en fait, pas « actuellement » (currently).' },
  { re: /\beventually\b/gi, msg: 'Attention : « eventually » = finalement, pas « éventuellement » (possibly).' },
  { re: /\bthe (\w+) which (?:is|are|was|were) (?:a |an )?(?:person|people|members?|researchers?)\b/gi, msg: '« who » pour les personnes.' },
  { re: /\b(make|made|making)\s+(a\s+)?research\b/gi, msg: 'On « does » ou « conducts » research.' },
  { re: /\bassist\s+(at|to)\b/gi, msg: '« attend » une réunion (« assist » = aider).' },
  { re: /\bpropose\s+(you|him|her|them|us)\s+to\b/gi, msg: '« suggest that you… » ou « invite you to… ».' },
  { re: /\bpermit(s|ted)?\s+to\b/gi, msg: '« allow someone to… » / « make it possible to… ».' },
  { re: /\s,/g, msg: 'Pas d\'espace avant la virgule en anglais.' },
  { re: /\s[;:!?]/g, msg: 'Pas d\'espace avant ; : ! ? en anglais.' },
  { re: /\b(very)\s+(unique|essential|crucial)\b/gi, msg: 'Style : « unique / essential / crucial » se passent de « very ».' },
];

export function check(text) {
  const issues = [];
  for (const r of RULES) {
    if (!r.msg) continue;
    r.re.lastIndex = 0;
    let m;
    while ((m = r.re.exec(text))) {
      issues.push({ index: m.index, match: m[0].trim(), msg: r.msg });
      if (!r.re.global) break;
    }
  }
  return issues.sort((a, b) => a.index - b.index);
}
