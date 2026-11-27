import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { Plugin } from 'vite';

const DEV_PAGE = 'games/battlecity/arena.txt';
const PAGE_MODULE = 'virtual:battle-city-page';
const RESOLVED_PAGE_MODULE = '\0' + PAGE_MODULE;

function readMedia(directory: string, extension: string, mime: string) {
  return Object.fromEntries(fs.readdirSync(directory)
    .filter((entry) => path.extname(entry) === extension)
    .sort()
    .map((entry) => [path.basename(entry, extension),
      'data:' + mime + ';base64,' + fs.readFileSync(path.join(directory, entry), 'base64')]));
}

export function packBattleCity(directory: string) {
  const template = fs.readFileSync(path.join(directory, 'BattleCity.html'), 'utf8').replace(/\r\n/g, '\n');
  const scriptTag = /[ \t]*<script (?:type="text\/javascript" )?src="(src\/[\w.]+\.js)"><\/script>\n/g;
  const scripts = [...template.matchAll(scriptTag)].map(([, file]) =>
    fs.readFileSync(path.join(directory, file), 'utf8').replace(/\r\n/g, '\n').trimEnd());
  const readMediaData = 'var BattleCityMedia = JSON.parse(document.getElementById("battlecity-media").textContent);';
  const script = [readMediaData, ...scripts].join('\n;\n');
  const hash = 'sha256-' + createHash('sha256').update(script).digest('base64');
  const images = readMedia(path.join(directory, 'images'), '.png', 'image/png');
  const sounds = readMedia(path.join(directory, 'sound'), '.mp3', 'audio/mpeg');
  const font = fs.readFileSync(path.join(directory, 'fonts/prstart.ttf'), 'base64');
  const css = fs.readFileSync(path.join(directory, 'css/BattleCity.css'), 'utf8')
    .replace(/\r\n/g, '\n')
    .replace("url('../fonts/prstart.ttf')", 'url(data:font/ttf;base64,' + font + ')');
  const policy = "default-src 'none'; script-src '" + hash + "'; style-src 'unsafe-inline'; " +
    "img-src data:; font-src data:; base-uri 'none'; form-action 'none'";
  const html = template.replace(scriptTag, '')
    .replace('</head>', () => '<meta http-equiv="Content-Security-Policy" content="' + policy + '">\n</head>')
    .replace(/<link [^>]+href="css\/BattleCity\.css"[^>]*>/, () => '<style>' + css + '</style>')
    .replace('</body>', () => '<script id="battlecity-media" type="application/json">' +
      JSON.stringify({ images, sounds }) + '</script>\n<script>' + script + '</script>\n</body>');
  const version = createHash('sha256').update(html).digest('hex').slice(0, 16);
  return { html, hash, page: 'games/battlecity/arena-' + version + '.txt' };
}

export function battleCityPlugin(addPrecacheAsset: (asset: string) => void): Plugin {
  let source: string;
  let output: string;
  let root: string;
  let packed: ReturnType<typeof packBattleCity> | undefined;
  return {
    name: 'pack-battle-city',
    configResolved(config) {
      root = config.root;
      source = path.join(root, 'vendor', 'battlecity');
      output = path.resolve(root, config.build.outDir);
      if (config.command !== 'serve') packed = packBattleCity(source);
    },
    resolveId(id) {
      if (id === PAGE_MODULE) return RESOLVED_PAGE_MODULE;
    },
    load(id) {
      if (id === RESOLVED_PAGE_MODULE) return 'export default ' + JSON.stringify(packed?.page ?? DEV_PAGE);
    },
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        const url = request.url?.split('?')[0];
        if (url !== '/' + DEV_PAGE && url !== server.config.base + DEV_PAGE) return next();
        response.setHeader('Content-Type', 'text/plain; charset=utf-8');
        response.end(packBattleCity(source).html);
      });
    },
    closeBundle: {
      order: 'pre',
      handler() {
        if (!packed) return;
        const { html, hash, page } = packed;
        for (const config of ['public/_headers', 'firebase.json']) {
          if (!fs.readFileSync(path.join(root, config), 'utf8').includes("'" + hash + "'")) {
            throw new Error(config + ' must allow the Tank Arena script with ' + hash);
          }
        }
        const file = path.join(output, page);
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.writeFileSync(file, html);
        addPrecacheAsset(page);
      },
    },
  };
}
