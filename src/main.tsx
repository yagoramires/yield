import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import { DataProvider } from "./state/DataProvider";
import { Login } from "./cloud/Login";
import { useSession } from "./cloud/session";
import { bindOnboarding } from "./onboarding/state";
import { ActingOwnerProvider } from "./cloud/actingOwner";
import "./ui/theme"; // aplica o tema antes da primeira tela
import "./theme.css";

function Root() {
  const session = useSession();
  if (session) bindOnboarding(session.userId); // antes do App montar: o wizard depende de quem entrou
  return session ? <ActingOwnerProvider key={session.userId} self={session.userId} selfName={session.name}><DataProvider><App /></DataProvider></ActingOwnerProvider> : <Login />;
}

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <Root />
  </React.StrictMode>,
);

// PWA: só em produção e fora do Tauri (o app de mesa já tem tudo local)
if ("serviceWorker" in navigator && import.meta.env.PROD && !("__TAURI_INTERNALS__" in window)) {
  navigator.serviceWorker.register("/sw.js").catch(() => { /* sem service worker o app só não instala offline */ });
}
