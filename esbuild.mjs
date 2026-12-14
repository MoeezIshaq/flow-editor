import { build } from 'esbuild';
const common = { bundle: true, sourcemap: true, logLevel: 'info' };
await build({ ...common, entryPoints: ['src/host/extension.ts'], outfile: 'dist/extension.js', platform: 'node', format: 'cjs', external: ['vscode'] });
await build({ ...common, entryPoints: ['src/webview/main.ts'], outfile: 'dist/webview.js', platform: 'browser', format: 'iife', loader: { '.css': 'css', '.aff': 'text', '.dic': 'text' } });
await build({ ...common, entryPoints: ['src/webview/webview.css'], outfile: 'dist/webview.css' });
