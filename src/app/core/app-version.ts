// Only the field is bundled: esbuild leaves out the rest of package.json
import { version } from '../../../package.json';

/**
 * The version of the app (7.4k5), from package.json: «Informar de un problema» sends it, so a report
 * says which app the student had. It goes to 1.0.0 with the version 1.0 (7.4h5).
 */
export const APP_VERSION = version;
