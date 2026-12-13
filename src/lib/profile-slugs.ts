import type { Candidate } from './schemas';

export function candidateNameSlug(candidate: Pick<Candidate, 'givenName' | 'familyName'>): string {
  return `${candidate.givenName} ${candidate.familyName}`
    .normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
    .replace(/[^a-z0-9]+/gu, '-').replace(/^-|-$/gu, '');
}

interface ProfileAddress {
  key: string;
  path: string;
  candidate: Candidate;
}

export function assignProfilePaths(profiles: ProfileAddress[]): Record<string, string> {
  const groups = new Map<string, Array<{ key: string; path: string }>>();
  for (const { key, path, candidate } of profiles) {
    const name = candidateNameSlug(candidate);
    if (!name) throw new Error(`${key}: candidate name cannot form a slug`);
    const base = `${path.slice(0, path.lastIndexOf('/kandidat/') + '/kandidat/'.length)}${name}/`;
    const group = groups.get(base) ?? [];
    group.push({ key, path });
    groups.set(base, group);
  }

  const paths = new Map<string, string>();
  // Reserve every bare name before allocating numbers, including a name that ends in a digit.
  const used = new Set(groups.keys());
  for (const [base, group] of groups) {
    const prefix = base.slice(0, -1);
    for (const { key, path } of group) {
      const suffix = path.startsWith(`${prefix}-`) ? path.slice(prefix.length + 1, -1) : '';
      // Keep short published disambiguators, including the two existing degree-based addresses.
      const legacyDegree = base === '/liptovsky-mikulas/2026/kandidat/rudolf-urbanovic/' && /^(ing|ma)$/u.test(suffix);
      if (path === base || ((!used.has(path)) && (/^[1-9]\d*$/u.test(suffix) || legacyDegree))) {
        paths.set(key, path);
        used.add(path);
      }
    }
  }

  for (const [base, group] of groups) {
    let number = 1;
    group.sort((left, right) => left.key < right.key ? -1 : left.key > right.key ? 1 : 0);
    for (const { key } of group) {
      if (paths.has(key)) continue;
      if (group.length === 1) {
        paths.set(key, base);
        continue;
      }
      let path = `${base.slice(0, -1)}-${number++}/`;
      while (used.has(path)) path = `${base.slice(0, -1)}-${number++}/`;
      paths.set(key, path);
      used.add(path);
    }
  }

  return Object.fromEntries([...paths].sort(([left], [right]) => left < right ? -1 : left > right ? 1 : 0));
}
