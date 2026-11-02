import React from 'react';
const toPascal=(n)=>n.includes('-')?n.split('-').map(s=>s[0].toUpperCase()+s.slice(1)).join(''):n[0].toUpperCase()+n.slice(1);
export function Icon({name,size=24,color='currentColor',strokeWidth=2,fill='none',style,className}){
  const lib=typeof window!=='undefined'&&window.lucide&&window.lucide.icons;
  let node=lib?(lib[toPascal(name)]||lib[name]):null;
  if(node&&node[0]==='svg')node=node[2];
  return React.createElement('svg',{xmlns:'http://www.w3.org/2000/svg',width:size,height:size,viewBox:'0 0 24 24',fill,stroke:color,strokeWidth,strokeLinecap:'round',strokeLinejoin:'round',style:{flexShrink:0,display:'block',...style},className,'aria-hidden':true},
    (node||[]).map(([tag,attrs],i)=>React.createElement(tag,{key:i,...attrs})));
}
