export const cls = (...a: (string | false | null | undefined | 0)[]): string => a.filter(Boolean).join(' ');
