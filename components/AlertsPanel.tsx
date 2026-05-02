import { AlertTriangle, Info, Siren } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { RiskAlert } from "@/lib/alert-system";

function iconForLevel(level: RiskAlert["level"]) {
  if (level === "critical") return <Siren className="h-4 w-4 text-red-400" />;
  if (level === "warning") return <AlertTriangle className="h-4 w-4 text-amber-300" />;
  return <Info className="h-4 w-4 text-cyan-300" />;
}

export function AlertsPanel({ alerts }: { alerts: RiskAlert[] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Risk Alerts</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {alerts.map((alert) => (
          <div key={alert.title} className="rounded-lg border border-slate-700 bg-slate-950/70 p-3">
            <div className="mb-1 flex items-center gap-2 text-sm font-semibold">
              {iconForLevel(alert.level)}
              <span>{alert.title}</span>
            </div>
            <p className="text-sm text-slate-300">{alert.message}</p>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}
