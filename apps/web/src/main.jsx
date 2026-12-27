import React from "react";
import { createRoot } from "react-dom/client";
import { App } from "@bksc/ui";
import { createWebDataSource } from "./webDataSource.js";

const dataSource = createWebDataSource();
createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <App dataSource={dataSource} variant="web" />
  </React.StrictMode>
);
