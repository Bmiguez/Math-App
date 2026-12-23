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

const page = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${title}</title>
<meta name="claude:search" content="Treino de cálculo mental em português para reuniões de negócio. A pessoa escolhe um de cinco níveis e responde contra o relógio questões de percentual, margem, regra de três, juros e equações para achar o x, com dica de resolução em cada resposta. Tem calculadoras de reunião e painel de desempenho. Visual azul com teclado numérico próprio.">
<meta name="description" content="Treino e execução de cálculos mentais para reuniões de negócio.">
<style>
${css}
</style>
</head>
<body>
<div id="root"></div>
<script type="module">
${js.replace(/<\/script/gi, '<\\/script')}
</script>
</body>
</html>
`;
writeFileSync(output, page);
rmSync(path.join(outDir, 'assets'), { recursive: true, force: true });
console.log(`standalone: ${output} (${(page.length / 1024).toFixed(0)} KB)`);
