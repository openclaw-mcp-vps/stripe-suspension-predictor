import nodemailer from "nodemailer";
import type { RiskAssessment } from "@/lib/risk-analyzer";

export type RiskAlert = {
  title: string;
  level: "info" | "warning" | "critical";
  message: string;
};

export function buildAlerts(assessment: RiskAssessment): RiskAlert[] {
  const alerts: RiskAlert[] = [];

  if (assessment.metrics.disputeRate >= 0.0075) {
    alerts.push({
      title: "Dispute Threshold Breach",
      level: "critical",
      message: `Dispute rate reached ${(assessment.metrics.disputeRate * 100).toFixed(2)}%, above the 0.75% intervention threshold.`
    });
  }

  if (assessment.metrics.refundRate >= 0.08) {
    alerts.push({
      title: "Refund Rate Climbing",
      level: "warning",
      message: `Refund rate is ${(assessment.metrics.refundRate * 100).toFixed(2)}% this month and needs checkout expectation fixes.`
    });
  }

  if (assessment.metrics.volatilityIndex > 0.6) {
    alerts.push({
      title: "Transaction Pattern Volatility",
      level: "warning",
      message:
        "Abnormal ticket-size volatility detected. Processor fraud models may classify this as unstable merchant behavior."
    });
  }

  if (assessment.riskBand === "low" && alerts.length === 0) {
    alerts.push({
      title: "Risk Baseline Stable",
      level: "info",
      message: "No immediate processor risk spikes were found. Maintain weekly monitoring cadence."
    });
  }

  return alerts;
}

export async function sendRiskAlertEmail(params: {
  companyName: string;
  assessment: RiskAssessment;
  alerts: RiskAlert[];
}) {
  const host = process.env.SMTP_HOST;
  const port = process.env.SMTP_PORT ? Number(process.env.SMTP_PORT) : undefined;
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  const from = process.env.ALERT_FROM_EMAIL;
  const to = process.env.ALERT_TO_EMAIL;

  if (!host || !port || !user || !pass || !from || !to) {
    return { delivered: false, reason: "email_not_configured" as const };
  }

  const transporter = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: {
      user,
      pass
    }
  });

  const lines = params.alerts.map((alert) => `- [${alert.level.toUpperCase()}] ${alert.title}: ${alert.message}`).join("\n");

  await transporter.sendMail({
    from,
    to,
    subject: `Processor risk alert: ${params.companyName} (${params.assessment.riskBand.toUpperCase()})`,
    text: `Risk score: ${params.assessment.riskScore}\nConfidence: ${params.assessment.confidence}%\n\n${lines}`
  });

  return { delivered: true as const };
}
