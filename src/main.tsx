import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import { DataProvider } from "./state/DataProvider";
import { Login } from "./cloud/Login";
import { useSession } from "./cloud/session";
import { ActingOwnerProvider } from "./cloud/actingOwner";
import "./ui/theme"; // aplica o tema antes da primeira tela
import "./theme.css";

function Root() {
  const session = useSession();
  return session ? <ActingOwnerProvider key={session.userId} self={session.userId} selfName={session.name}><DataProvider><App /></DataProvider></ActingOwnerProvider> : <Login />;
}

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <Root />
  </React.StrictMode>,
);
