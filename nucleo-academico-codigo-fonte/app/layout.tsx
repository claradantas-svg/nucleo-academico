import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = { title: "Núcleo Acadêmico | Gestão da pesquisa", description: "Central colaborativa para produção científica e acompanhamento de bolsistas.", icons:{icon:"/favicon.svg"} };
export default function RootLayout({children}:{children:React.ReactNode}) {return <html lang="pt-BR"><body>{children}</body></html>}
