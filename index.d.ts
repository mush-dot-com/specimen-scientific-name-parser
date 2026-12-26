export type Span = { start: number; end: number; raw: string };
export type Hit<T> = Span & {
  status: "parsed" | "review";
  value: T | null;
  alternatives: T[];
  warnings: string[];
};
export type Result<T> = { hits: Hit<T>[] };
export type NameValue = {
  genus: string;
  species: string;
  infraspecific: string | null;
  rank: string | null;
  qualifier: string | null;
  authorship: string | null;
  canonical: string;
};
/** Extract name candidates; offsets are half-open UTF-16 indices in the original text. */
export declare function parseScientificNames(text: string): Result<NameValue>;
