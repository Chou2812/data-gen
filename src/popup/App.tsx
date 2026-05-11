import { useState } from "react";

import { Tabs, type TabItem } from "@/components/ui/tabs";
import { MetaTitleTab } from "@/popup/tabs/MetaTitleTab";
import { ModelLookupTab } from "@/popup/tabs/ModelLookupTab";
import { QaGenerationTab } from "@/popup/tabs/QaGenerationTab";
import { WorkflowInformationTab } from "@/popup/tabs/WorkflowInformationTab";

const TABS: TabItem[] = [
  { id: "qa", label: "QA Gen", content: <QaGenerationTab /> },
  { id: "model", label: "Model Lookup", content: <ModelLookupTab /> },
  { id: "metaTitle", label: "Meta Title", content: <MetaTitleTab /> },
  {
    id: "workflow",
    label: "Workflow Info",
    content: <WorkflowInformationTab />,
  },
];

export default function App() {
  const [active, setActive] = useState(TABS[0].id);
  return (
    <div className="flex flex-col">
      <header className="px-3 pt-3">
        <h1 className="text-sm font-semibold">Data Gen</h1>
      </header>
      <Tabs items={TABS} value={active} onChange={setActive} />
    </div>
  );
}
