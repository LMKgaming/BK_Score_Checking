import React from "react";
import { createRoot } from "react-dom/client";
import { App } from "@bksc/ui";
import { createExtensionDataSource } from "./extensionDataSource.js";

const dataSource = createExtensionDataSource();
createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <App dataSource={dataSource} variant="dashboard" />
  </React.StrictMode>
);
