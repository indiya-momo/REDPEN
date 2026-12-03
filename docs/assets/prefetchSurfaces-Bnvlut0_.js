import{K as f,u as i,e as l}from"./index-Bssp5KRW.js";const r=800;function a(c){const n=new Set;for(const e of c??[]){const t=String((e==null?void 0:e.text)??"");if(t){t.length<=f&&i(t)&&n.add(t);for(const s of t.split(`
`)){const o=s.trimEnd();!o||!i(o)||n.add(l(o))}}}return[...n].slice(0,r)}export{a as collectRuleCheckKiwiPrefetchSurfaces};
