import { getChatGPTUser } from "../../chatgpt-auth";
import { NextResponse } from "next/server";
export const dynamic = "force-dynamic";
export async function GET(req:Request) {
  if (!await getChatGPTUser()) return NextResponse.json({error:"Entre para pesquisar."},{status:401});
  const u=new URL(req.url), q=(u.searchParams.get("q")||"").trim().slice(0,250), mode=u.searchParams.get("mode")==="journals"?"journals":"works";
  if(q.length<2)return NextResponse.json({error:"Digite pelo menos dois caracteres."},{status:400});
  try {
    const target=new URL("https://api.crossref.org/"+mode);
    target.searchParams.set("query",q); target.searchParams.set("rows","12");
    const res=await fetch(target,{headers:{"Accept":"application/json"},signal:AbortSignal.timeout(12000)});
    if(!res.ok) throw Error("Fonte indisponível");
    const raw=await res.json() as any;
    const items=(raw.message?.items||[]).map((x:any)=>mode==="journals"?{
      title:x.title||"Periódico", journal:x.publisher||"", issn:(x.ISSN||[]).join(", "), url:x.ISSN?.[0]?"https://portal.issn.org/resource/ISSN/"+x.ISSN[0]:"",kind:"journal"
    }:{
      title:x.title?.[0]||"Sem título",authors:(x.author||[]).slice(0,12).map((a:any)=>[a.given,a.family].filter(Boolean).join(" ")).join("; "),journal:x["container-title"]?.[0]||"",year:x.published?.["date-parts"]?.[0]?.[0]||"",doi:x.DOI||"",url:x.DOI?"https://doi.org/"+x.DOI:x.URL||"",kind:"reference"
    });
    return NextResponse.json({items,source:"Crossref",checkedAt:new Date().toISOString()},{headers:{"Cache-Control":"no-store"}});
  }catch{return NextResponse.json({error:"A consulta ao Crossref está temporariamente indisponível. Use os atalhos de pesquisa externa abaixo."},{status:502});}
}
