export type Kind="article"|"student"|"project"|"task"|"reference"|"journal"|"plan"|"activity";
export type RecordItem={id:string;kind:Kind;title:string;status?:string;type?:string;authors?:string;journal?:string;url?:string;doi?:string;issn?:string;year?:string;email?:string;course?:string;project?:string;supervisor?:string;responsible?:string;start?:string;end?:string;date?:string;notes?:string;progress?:string;priority?:string;updatedAt?:number;[key:string]:any};
export type Persist=(items:RecordItem[])=>Promise<boolean>;
export type Remove=(id:string)=>Promise<boolean>;
export const newId=()=>crypto.randomUUID();
export const iso=(d=new Date())=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
export const shift=(date:string,n:number)=>{const d=new Date(date+"T12:00:00");d.setDate(d.getDate()+n);return iso(d)};
export const fmtDate=(date?:string)=>date?new Date(date+"T12:00:00").toLocaleDateString("pt-BR",{day:"2-digit",month:"short",year:"numeric"}):"—";
export const safeHref=(url?:string)=>{try{const u=new URL(url||"");return ["http:","https:"].includes(u.protocol)?u.href:""}catch{return""}};
export function downloadCSV(name:string,head:string[],rows:any[][]){const escape=(v:any)=>{let s=String(v??"");if(/^[=+\-@\t\r\n]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"'};const content="\ufeff"+[head,...rows].map(row=>row.map(escape).join(";")).join("\r\n");const href=URL.createObjectURL(new Blob([content],{type:"text/csv;charset=utf-8;"})),a=document.createElement("a");a.href=href;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(href),1000)}
