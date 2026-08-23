import React from "react";
import ReactDOM from "react-dom/client";
import LessonPlayerQAHarness from "./lesson-player/qa/LessonPlayerQAHarness";
import "./lesson-player/lesson-player.css";
import "./lesson-player/qa/qa-harness.css";

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <LessonPlayerQAHarness />
  </React.StrictMode>,
);
