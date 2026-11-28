import { useState } from "react";
import { BriefConverterTab } from "@/popup/tabs/BriefConverterTab";
import { JiraTab } from "@/popup/tabs/JiraTab";

import { Tabs, type TabItem } from "@/components/ui/tabs";
import { MetaTitleTab } from "@/popup/tabs/MetaTitleTab";
import { ModelFamilyTab } from "@/popup/tabs/ModelFamilyTab";
import { ModelLookupTab } from "@/popup/tabs/ModelLookupTab";
import { QaGenerationTab } from "@/popup/tabs/QaGenerationTab";
import { WorkflowInformationTab } from "@/popup/tabs/WorkflowInformationTab";

const TABS: TabItem[] = [
  { id: "qa", label: "QA Gen", content: <QaGenerationTab /> },
  { id: "model", label: "Model Lookup", content: <ModelLookupTab /> },
  { id: "modelFamily", label: "Model Family", content: <ModelFamilyTab /> },
  { id: "metaTitle", label: "Meta Title", content: <MetaTitleTab /> },
  {
    id: "workflow",
    label: "Workflow Info",
    content: <WorkflowInformationTab />,
  },
  { id: "jira", label: "JIRA", content: <JiraTab /> },
  { id: "brief", label: "Brief Converter", content: <BriefConverterTab /> },
];

export default function App() {
  const [active, setActive] = useState(TABS[0].id);
  const iconUrl =
    typeof chrome !== "undefined" && chrome.runtime?.getURL
      ? chrome.runtime.getURL("icons/icon.png")
      : "/icons/icon.png";
  return (
    <div className="flex flex-col">
      <header className="flex items-center gap-2.5 border-b border-border bg-gradient-to-br from-brand-purple-soft via-background to-brand-cream/50 px-3.5 py-3">
        <img
          src={iconUrl}
          alt=""
          className="size-7 rounded-md shadow-soft"
        />
        <div className="flex flex-col leading-tight">
          <h1 className="text-sm font-semibold tracking-tight text-foreground">
            Data Gen
          </h1>
          <span className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
            PIM toolkit
          </span>
        </div>
      </header>
      <Tabs
        items={TABS}
        value={active}
        onChange={setActive}
        tabListClassName="grid grid-cols-4"
      />
      <Signature />
    </div>
  );
}

function Signature() {
  return (
    <footer className="mt-2 border-t border-border bg-gradient-to-b from-transparent to-brand-purple-soft/40 px-3 py-2 text-center text-[10px] text-muted-foreground">
      Made by{" "}
      <span className="font-semibold text-foreground">Minh Chau Pham</span>
    </footer>
  );
}
