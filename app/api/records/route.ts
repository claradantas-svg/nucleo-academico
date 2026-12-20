import { getChatGPTUser } from "../../chatgpt-auth";
import { getDb } from "../../../db";
import { records } from "../../../db/schema";
import { eq, desc, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
export const dynamic = "force-dynamic";
const kinds = ["article", "student", "project", "task", "reference", "journal", "plan", "activity"];
export async function GET() {
  const user = await getChatGPTUser();
  if (!user) return NextResponse.json({error:"Entre com sua conta para acessar os registros."},{status:401});
  try {
    const rows = await getDb().select().from(records).orderBy(desc(records.updatedAt));
    return NextResponse.json({records: rows.map(r=>({...JSON.parse(r.data), id:r.id, kind:r.kind, updatedAt:r.updatedAt})),user:user.displayName}, {headers:{"Cache-Control":"no-store"}});
  } catch { return NextResponse.json({error:"Não foi possível carregar os registros."},{status:500}); }
}
export async function POST(req:Request) {
  const user = await getChatGPTUser();
  if (!user) return NextResponse.json({error:"Acesso não autenticado."},{status:401});
  if (req.headers.get("sec-fetch-site")==="cross-site") return NextResponse.json({error:"Origem inválida."},{status:403});
  try {
    const body = await req.json() as any;
    if (body.action==="delete") {
      if (typeof body.id!=="string" || body.id.length>100) return NextResponse.json({error:"Identificador inválido."},{status:400});
      await getDb().delete(records).where(eq(records.id,body.id));
      return NextResponse.json({ok:true});
    }
    const list = body.action==="bulk" ? body.records : [body.record];
    if (!Array.isArray(list)||!list.length||list.length>400) return NextResponse.json({error:"Registros inválidos."},{status:400});
    for (const r of list) {
      if (!r || !kinds.includes(r.kind)||typeof r.id!=="string"||r.id.length>100||typeof r.title!=="string"||!r.title.trim()||JSON.stringify(r).length>30000) return NextResponse.json({error:"Dados inválidos."},{status:400});
    }
    const db=getDb(), now=Date.now();
    const values=list.map(r=>{const {id,kind,updatedAt,...fields}=r;return {id,kind,data:JSON.stringify(fields),updatedAt:now,updatedBy:user.userId}});
    const statements=[];
    for(let i=0;i<values.length;i+=15) statements.push(db.insert(records).values(values.slice(i,i+15)).onConflictDoUpdate({target:records.id,set:{kind:sql`excluded.kind`,data:sql`excluded.data`,updatedAt:sql`excluded.updated_at`,updatedBy:sql`excluded.updated_by`}}));
    if(statements.length===1)await statements[0];else await db.batch([statements[0],...statements.slice(1)]);
    return NextResponse.json({ok:true});
  } catch { return NextResponse.json({error:"Não foi possível salvar. Tente novamente."},{status:500}); }
}
