import pkg from '../../package.json' with { type: 'json' };

export const APP_VERSION = `v${pkg.version}`;

const now = new Date();
const pad = (n: number) => String(n).padStart(2, '0');
export const BUILD_STAMP = `${pad(now.getDate())}/${pad(now.getMonth() + 1)} ${pad(now.getHours())}:${pad(now.getMinutes())}`;
