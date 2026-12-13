import {presetPattern} from './review.js';
import { assets } from './assets.generated.js';
import {escapeHtml,formatInline,termKey,parseAvoidTerms,matchingTermLines,createFenceReader,sectionHeading,draftSections,sectionChanges,emptyDraftSections,clean,inline,bullets,normalize,scope,changeMessage,renderHtml,openIntakeTopics,intakeQuestions,isPlaceholder,overlapKey,overlapItem,firstScopeOverlap,firstDraftOverlap,draftTimingMismatch,draftLines,draftOverlaps,draftDuplicates,draftPlaceholders,draftComments,sectionInsideComment,projectSpec,parseProject} from './core.js';
export function buildUi():string {
 let page=assets.template;const css=assets.css;const app=assets.app;
 const helpers = [escapeHtml, formatInline, openIntakeTopics, clean, inline, bullets, normalize, isPlaceholder, overlapKey, overlapItem, draftLines];
 const api = {termKey, parseAvoidTerms, matchingTermLines, createFenceReader, sectionHeading, draftSections, sectionChanges, emptyDraftSections, scope, changeMessage, renderHtml, intakeQuestions, firstScopeOverlap, firstDraftOverlap, draftOverlaps, draftDuplicates, draftTimingMismatch, draftPlaceholders, draftComments, sectionInsideComment, projectSpec, parseProject};
 const declarations = [...helpers, ...Object.values(api)].map(fn => fn.toString()).join('\n');
 const code = `const Scopebox = (() => {\n${declarations}\nreturn {${Object.keys(api).join(',')}, presetPattern: ${presetPattern}};\n})();\n${app}`;
 page=page.replace("default-src 'self'; connect-src 'none'; img-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'", "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'none'; img-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'");
 page=page.replace('<link rel="stylesheet" href="style.css">',`<style>${css}</style>`).replace('<script defer src="src/core.js"></script><script defer src="src/app.js"></script>','').replace('</body>',`<script>${code}</script></body>`);
 return page;
}
