// Builds the no-server version as a single self-contained HTML file
// (JS and CSS inlined), suitable for static hosting or a claude.ai Artifact.
// Usage: node scripts/build-standalone.mjs [output.html]
import { build } from 'vite';
import { readFileSync, writeFileSync, rmSync } from 'node:fs';
import path from 'node:path';

const outDir = path.resolve('dist-standalone');
const output = path.resolve(process.argv[2] || 'dist-standalone/calculo-agil.html');

process.env.VITE_LOCAL_MODE = '1';
await build({ base: './', logLevel: 'warn', build: { outDir, emptyOutDir: true, modulePreload: false } });

const html = readFileSync(path.join(outDir, 'index.html'), 'utf8');
const asset = (href) => readFileSync(path.join(outDir, href.replace(/^\.\//, '')), 'utf8');

const css = [...html.matchAll(/<link rel="stylesheet"[^>]*href="([^"]+)"[^>]*>/g)].map((m) => asset(m[1])).join('\n');
const js = [...html.matchAll(/<script type="module"[^>]*src="([^"]+)"[^>]*><\/script>/g)].map((m) => asset(m[1])).join('\n');
const title = /<title>(.*?)<\/title>/.exec(html)[1];

const page = `<title>${title}</title>
<meta name="description" content="Treino e execução de cálculos mentais para reuniões de negócio.">
<style>
${css}
</style>
<div id="root"></div>
<script type="module">
${js.replace(/<\/script/gi, '<\\/script')}
</script>
`;
writeFileSync(output, page);
rmSync(path.join(outDir, 'assets'), { recursive: true, force: true });
console.log(`standalone: ${output} (${(page.length / 1024).toFixed(0)} KB)`);
