import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import { DataProvider } from "./state/DataProvider";
import { Login } from "./cloud/Login";
import { useSession } from "./cloud/session";
import { configMissing } from "./cloud/supabase";
import { UpdateBanner } from "./ui/Atualizacao";
import { Abrindo } from "./ui/Abrindo";
import { Bloqueio } from "./ui/Bloqueio";
import { bindOnboarding } from "./onboarding/state";
import { ActingOwnerProvider } from "./cloud/actingOwner";
import "./ui/theme"; // aplica o tema antes da primeira tela
import "@fontsource-variable/geist";
import "@fontsource-variable/geist-mono";
import "@fontsource-variable/instrument-sans";
import "./index.css"; // Tailwind + tokens do shadcn

// build sem as VITE_SUPABASE_*: aviso claro e a faixa do updater, para o app de mesa ainda receber a versão corrigida
const ConfigAusente = () => (
  <>
    <UpdateBanner />
    <main className="p-8">
      <h1 className="text-xl font-bold text-foreground">Configuração ausente</h1>
      <p className="mt-1 text-sm text-muted-foreground">Configuração ausente: VITE_SUPABASE_URL/VITE_SUPABASE_ANON_KEY. Esta versão foi gerada sem o endereço do servidor.</p>
    </main>
  </>
);

function Root() {
  const session = useSession();
  if (session === undefined) return <Abrindo />; // lendo a sessão guardada: nem Login nem app, sem piscar a tela de entrar
  if (session) bindOnboarding(session.userId, session.onboarded); // antes do App montar: o wizard depende de quem entrou
  return session ? <Bloqueio key={session.userId} userId={session.userId}><ActingOwnerProvider self={session.userId} selfName={session.name}><DataProvider><App /></DataProvider></ActingOwnerProvider></Bloqueio> : <Login />;
}

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    {configMissing ? <ConfigAusente /> : <Root />}
  </React.StrictMode>,
);

// PWA: só em produção e fora do Tauri (o app de mesa já tem tudo local)
if ("serviceWorker" in navigator && import.meta.env.PROD && !("__TAURI_INTERNALS__" in window)) {
  navigator.serviceWorker.register("/sw.js").catch(() => { /* sem service worker o app só não instala offline */ });
}
