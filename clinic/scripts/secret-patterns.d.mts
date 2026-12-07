export declare const SECRET_PATTERNS: { name: string; re: RegExp }[];
export declare function findSecrets(text: string): { name: string; line: number }[];
export declare function isForbiddenFile(path: string): boolean;
