import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import { AuthProvider } from "./auth/AuthProvider";
import { LearningCacheProvider } from "./auth/LearningCacheProvider";
import { LearnerProfileProvider } from "./auth/LearnerProfileProvider";

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <AuthProvider>
      <LearnerProfileProvider>
        <LearningCacheProvider>
          <App />
        </LearningCacheProvider>
      </LearnerProfileProvider>
    </AuthProvider>
  </React.StrictMode>,
);
