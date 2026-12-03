// Kennungen, die online bei allen gleich sind: Präfix = Spielernummer (offline leer)
export const ids = { pre: '' };
export const newId = (kind, n) => `${ids.pre}${kind}${n}`;
