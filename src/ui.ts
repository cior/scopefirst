import { assets } from './assets.generated.js';
import {clean,inline,bullets,normalize,scope,changeMessage,renderHtml,intakeQuestions} from './core.js';
export function buildUi():string {
 let page=assets.template;const css=assets.css;const app=assets.app;
 const code=`const clean=${clean.toString()};const inline=${inline.toString()};const bullets=${bullets.toString()};const normalize=${normalize.toString()};const scope=${scope.toString()};const changeMessage=${changeMessage.toString()};const renderHtml=${renderHtml.toString()};const Scopebox={scope,changeMessage,renderHtml,intakeQuestions:${intakeQuestions.toString()}};\n${app}`;
 page=page.replace("default-src 'self'; connect-src 'none'; img-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'", "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'none'; img-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'");
 page=page.replace('<link rel="stylesheet" href="style.css">',`<style>${css}</style>`).replace('<script defer src="src/core.js"></script><script defer src="src/app.js"></script>','').replace('</body>',`<script>${code}</script></body>`);
 return page;
}
