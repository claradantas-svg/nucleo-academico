import { getChatGPTUser } from "../../chatgpt-auth";
import { NextResponse } from "next/server";
import { env } from "cloudflare:workers";
export const dynamic = "force-dynamic";
const array=(v:any):any[]=>Array.isArray(v)?v:v?[v]:[];
const str=(v:any)=>v==null?"":typeof v==="object"?String(v.$??v.value??v.name??""):String(v);
const safe=(v:any)=>{try{const u=new URL(str(v));return ["http:","https:"].includes(u.protocol)?u.href:""}catch{return""}};
const json=async(url:URL|string,headers:Record<string,string>={})=>{const res=await fetch(url,{headers:{Accept:"application/json",...headers},signal:AbortSignal.timeout(14000)});if(!res.ok)throw Error("HTTP "+res.status);return await res.json() as any};
export async function GET(req:Request){
  if(!await getChatGPTUser())return NextResponse.json({error:"Entre com sua conta para consultar as bases."},{status:401});
  const uri=new URL(req.url), q=(uri.searchParams.get("q")||"").trim().slice(0,200), source=uri.searchParams.get("source")||"doaj";
  const config=env as unknown as Record<string,string|undefined>;
  const scopusAvailable=!!config.SCOPUS_API_KEY;
  if(uri.searchParams.has("config"))return NextResponse.json({scopusAvailable});
  if(q.length<2)return NextResponse.json({error:"Digite pelo menos dois caracteres."},{status:400});
  let items:any[]=[];
  try{
    if(source==="scopus"){
      if(!scopusAvailable)return NextResponse.json({error:"A consulta direta ao Scopus exige uma chave de API Elsevier configurada neste site. Use DOAJ ou Crossref, ou consulte o Scopus Sources pelo atalho."},{status:400});
      const issn=/^\d{4}-?\d{3}[\dXx]$/.test(q);
      const url=new URL("https://api.elsevier.com/content/serial/title"+(issn?"/issn/"+q:""));
      url.searchParams.set("view",issn?"CITESCORE":"STANDARD");if(!issn){url.searchParams.set("title",q);url.searchParams.set("count","15")}
      const headers:Record<string,string>={"X-ELS-APIKey":config.SCOPUS_API_KEY!};if(config.SCOPUS_INST_TOKEN)headers["X-ELS-Insttoken"]=config.SCOPUS_INST_TOKEN;
      const result=await json(url,headers);
      items=array(result["serial-metadata-response"]?.entry).filter(x=>x["dc:title"]).map(x=>{
        const info=x.citeScoreYearInfoList||{}, years=array(info.citeScoreYearInfo);
        const finalYears=years.filter(y=>/complete|final/i.test(str(y["@status"]??y.status))).sort((a,b)=>Number(str(b["@year"]??b.year))-Number(str(a["@year"]??a.year)));
        const year=str(info.citeScoreCurrentMetricYear)||str(finalYears[0]?.["@year"]??finalYears[0]?.year);
        const current=year?years.find(y=>str(y["@year"]??y.year)===year):undefined;
        const infoEntries=array(current?.citeScoreInformationList).flatMap(y=>array(y.citeScoreInfo));
        const areas=array(x["subject-area"]);
        const candidates=infoEntries.flatMap(y=>array(y.citeScoreSubjectRank)).map(rank=>{
          const code=str(rank.subjectCode??rank["@subjectCode"]??rank.subjectcode), value=str(rank.percentile??rank.citeScorePercentile);
          return {value:value===""?NaN:Number(value),category:str(areas.find(a=>str(a["@code"])===code))||str(rank.subjectArea)||code};
        }).filter(r=>Number.isFinite(r.value)&&r.value>=0&&r.value<=99&&r.category);
        const metric=candidates.sort((a,b)=>b.value-a.value)[0];
        const links=array(x.link),sourceId=str(x["source-id"]??x.sourceId),scopusUrl=safe(links.find(l=>l["@ref"]==="scopus-source")?.["@href"])||(sourceId?"https://www.scopus.com/sourceid/"+sourceId:"");
        return {title:str(x["dc:title"]),publisher:str(x["dc:publisher"]),issn:[str(x["prism:issn"]),str(x["prism:eIssn"])].filter(Boolean).join(", "),citescore:str(info.citeScoreCurrentMetric)||str(infoEntries[0]?.citeScore),scopusYear:year,scopusPercentile:metric?String(metric.value):"",scopusCategory:metric?.category||"",scopusAllCategories:candidates.map(c=>c.category+": "+c.value+"º").join("; "),scopusUrl,url:safe(links.find(l=>l["@ref"]==="homepage")?.["@href"]),source:"Scopus",sourceUrl:scopusUrl,verifiedAt:new Date().toISOString().slice(0,10)};
      });
    }else if(source==="crossref"){
      const url=new URL("https://api.crossref.org/journals");url.searchParams.set("query",q);url.searchParams.set("rows","15");
      const raw=await json(url);items=array(raw.message?.items).map(x=>({title:str(x.title),publisher:str(x.publisher),issn:array(x.ISSN).join(", "),source:"Crossref",sourceUrl:x.ISSN?.[0]?"https://portal.issn.org/resource/ISSN/"+x.ISSN[0]:"",verifiedAt:new Date().toISOString().slice(0,10)}));
    }else{
      const clean=q.replace(/[\\":*?~!(){}\[\]^|&+]/g," ").trim();
      if(!clean)return NextResponse.json({error:"Informe um nome, tema ou ISSN válido."},{status:400});
      const url=new URL("https://doaj.org/api/search/journals/"+encodeURIComponent(clean));url.searchParams.set("pageSize","15");
      const raw=await json(url);
      items=array(raw.results).map(r=>{
        const x=r.bibjson||{}, ids=[...array(x.identifier).filter(a=>/issn/i.test(a.type||"")).map(a=>str(a.id)),str(x.pissn),str(x.eissn)].filter(Boolean);
        const max=array(x.apc?.max).filter(a=>a.amount!=null&&a.currency), apc=x.apc?.has_apc===false?"Sem APC":x.apc?.has_apc===true&&!max.length?"APC informada, valor não fornecido":max.map(a=>str(a.currency)+" "+str(a.amount)).join(" / ");
        const subject=array(x.subject).map(a=>str(a.term??a)).filter(Boolean).join("; ");
        return {title:str(x.title),publisher:str(x.publisher?.name??x.publisher),issn:[...new Set(ids)].join(", "),access:"Aberto",apc,apcSource:"DOAJ — confirme na revista",area:subject,language:array(x.language??x.languages).map(str).filter(Boolean).join(", "),reviewTime:x.publication_time?.weeks!=null?str(x.publication_time.weeks)+" semanas (DOAJ)":"",url:safe(x.ref?.journal??array(x.link).find(l=>l.type==="homepage")?.url),source:"DOAJ",sourceUrl:ids[0]?"https://doaj.org/toc/"+ids[0]:"https://doaj.org/",verifiedAt:new Date().toISOString().slice(0,10)};
      }).filter(r=>r.title);
    }
    return NextResponse.json({items,source,checkedAt:new Date().toISOString(),scopusAvailable},{headers:{"Cache-Control":"no-store"}});
  }catch{return NextResponse.json({error:"A base "+(source==="scopus"?"Scopus":source==="crossref"?"Crossref":"DOAJ")+" não respondeu. Verifique o acesso e consulte os atalhos oficiais; os dados salvos permanecem disponíveis."},{status:502});}
}
