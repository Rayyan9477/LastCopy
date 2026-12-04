declare const __LASTCOPY_VERSION__: string;
declare const __LASTCOPY_BUILD__: string;

export interface BuildIdentity { version: string; build: string }
export const currentBuild: BuildIdentity = { version: __LASTCOPY_VERSION__, build: __LASTCOPY_BUILD__ };
