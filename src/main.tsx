import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import { DataProvider } from "./state/DataProvider";
import { Gate } from "./profiles/Gate";
import { IS_PHONE } from "./phone/phone";
import { PhoneBoot } from "./phone/PhoneBoot";
import { startPhone } from "./phone/desktop";
import "./ui/theme"; // aplica o tema antes da primeira tela
import "./theme.css";

const app = <Gate><DataProvider><App /></DataProvider></Gate>;
// fora do Tauri é a página do celular, servida pelo relay: o app só abre depois do canal com o computador
if (!IS_PHONE) void startPhone();

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    {IS_PHONE ? <PhoneBoot>{app}</PhoneBoot> : app}
  </React.StrictMode>,
);
