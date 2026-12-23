export type Edition = 'goldenfinger' | 'release';

export declare const EDITIONS: readonly Edition[];
export declare const DEFAULT_EDITION: Edition;
export declare const DEFAULT_SERVE_EDITION: Edition;
export declare const EDITION_ENV: string;
export declare const BOTH_EDITIONS_FLAG: string;
export declare const EDITION_FLAG: string;
export declare const EDITION_TAGS: Readonly<Record<Edition, string>>;

export interface AndroidEditionProfile {
  readonly packageId: string;
  readonly displayName: string;
  readonly iconDir: string;
  readonly signingProperties: string;
  readonly signingCertSha256: string;
}

export declare const ANDROID_EDITIONS: Readonly<Record<Edition, AndroidEditionProfile>>;

export interface EditionArg {
  edition: Edition | null;
  both: boolean;
  error: string | null;
}

export interface ResolveEditionInput {
  argv?: readonly string[];
  env?: Record<string, string | undefined>;
  command?: 'serve' | 'build';
}

export type ResolveEditionResult =
  | {
      ok: true;
      edition: Edition;
      goldenfinger: boolean;
      both: boolean;
      source: 'argv' | 'env' | 'default';
      error: null;
    }
  | { ok: false; error: string };

export declare function isEdition(value: unknown): value is Edition;
export declare function parseEditionArg(argv?: readonly string[]): EditionArg;
export declare function resolveEdition(input?: ResolveEditionInput): ResolveEditionResult;
export declare function editionTag(edition: Edition): string;
export declare function androidEditionProfile(edition: Edition): AndroidEditionProfile;
export declare function normalizeCertSha256(value: string): string;
export declare function parseApkSignerCertSha256(output: string): string[];
export declare function renderCordovaConfig(baseXml: string, edition: Edition): string;
export declare function androidApkFileName(
  version: string,
  options?: { edition?: Edition; debug?: boolean },
): string;
