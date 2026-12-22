import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import { DataProvider } from "./state/DataProvider";
import { Gate } from "./profiles/Gate";
import { Login } from "./cloud/Login";
import { useSession } from "./cloud/session";
import "./ui/theme"; // aplica o tema antes da primeira tela
import "./theme.css";

function Root() {
  const session = useSession();
  return session ? <Gate><DataProvider owner={session.userId}><App /></DataProvider></Gate> : <Login />;
}

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <Root />
  </React.StrictMode>,
);
