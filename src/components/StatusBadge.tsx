import { memo } from "react";
import { riskLabel } from "@/lib/format";
import type { RiskLevel } from "@/lib/types";

function StatusBadge({ risk }: { risk: RiskLevel }) {
  return (
    <span className={`risk-badge risk-${risk}`}>
      <span />
      {riskLabel(risk)}
    </span>
  );
}

export default memo(StatusBadge);
