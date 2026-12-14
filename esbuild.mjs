import { build } from 'esbuild';
const common = { bundle: true, sourcemap: true, logLevel: 'info' };
await build({ ...common, entryPoints: ['src/host/extension.ts'], outfile: 'dist/extension.js', platform: 'node', format: 'cjs', external: ['vscode'] });
await build({ ...common, entryPoints: ['src/webview/main.ts'], outfile: 'dist/webview.js', platform: 'browser', format: 'iife', loader: { '.css': 'css', '.aff': 'text', '.dic': 'text' } });
await build({ ...common, entryPoints: ['src/webview/webview.css'], outfile: 'dist/webview.css' });
await build({ ...common, entryPoints: ['src/webview/panel.ts'], define: { 'process.env.NODE_ENV': '"production"' }, conditions: ['production'], outfile: 'dist/panel.js', platform: 'browser', format: 'iife', loader: { '.css': 'css', '.woff': 'dataurl', '.woff2': 'dataurl', '.ttf': 'dataurl', '.eot': 'dataurl', '.svg': 'dataurl' } });
await build({ ...common, entryPoints: ['src/webview/panel.css'], outfile: 'dist/panel-base.css' });
await build({ ...common, entryPoints: ['src/mcp/server.ts'], outfile: 'dist/mcp-server.js', platform: 'node', format: 'cjs' });
