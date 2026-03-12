import { device } from "detox";
import { isWallet40, launchApp, setupEnvironment } from "./helpers/commonHelpers";
import { close as closeBridge, getLogs } from "./bridge/server";
import { getEnv, setEnv } from "@ledgerhq/live-env";
import { allure } from "jest-allure2-reporter/api";

type WebviewConsoleEntry = { timestamp?: string; level?: string; text?: string };

const TS_WIDTH = 28;
const LEVEL_WIDTH = 7;
const INDENT = "  ";

/** Strip Chrome-style %c formatting and CSS from console message text */
function stripConsoleFormatting(text: string): string {
  return text
    .replace(/%c\s*\[[^\]]*\]\s*/g, "") // %c[WindowMessage]
    .replace(/%c[^%]*?(?=\s*\{|$)/g, "") // %c anything before { or EOL
    .replace(/\s*background:\s*#[0-9a-fA-F]+\s*;\s*color:\s*#[0-9a-fA-F]+\s*;?\s*/g, "")
    .replace(/\s*color:\s*#[0-9a-fA-F]+\s*;?\s*/g, "")
    .trim();
}

/** If message ends with JSON, return [summary, prettyJson]; else return [fullText, null] */
function splitSummaryAndJson(text: string): { summary: string; body: string | null } {
  const brace = text.indexOf("{");
  const bracket = text.indexOf("[");
  const jsonStart = brace === -1 ? bracket : bracket === -1 ? brace : Math.min(brace, bracket);
  if (jsonStart === -1) {
    return { summary: text, body: null };
  }
  const summary = text.slice(0, jsonStart).trim();
  const jsonStr = text.slice(jsonStart);
  try {
    const parsed = JSON.parse(jsonStr);
    const body = JSON.stringify(parsed, null, 2);
    return { summary: summary || "(JSON)", body };
  } catch {
    return {
      summary: text.slice(0, 200) + (text.length > 200 ? "…" : ""),
      body: null,
    };
  }
}

function formatWebviewConsoleLogs(entries: WebviewConsoleEntry[]): string {
  const lines: string[] = [
    "TIMESTAMP                      | LEVEL   | MESSAGE",
    "-------------------------------|---------|--------",
  ];

  for (const e of entries) {
    const ts = (e.timestamp ?? "").slice(0, TS_WIDTH).padEnd(TS_WIDTH);
    const level = (e.level ?? "log").toUpperCase().padEnd(LEVEL_WIDTH);
    const raw = (e.text ?? "").replace(/\n/g, " ");
    const cleaned = stripConsoleFormatting(raw);
    const { summary, body } = splitSummaryAndJson(cleaned);
    const summaryLine = summary.length > 120 ? summary.slice(0, 120) + "…" : summary;
    lines.push(`${ts} | ${level} | ${summaryLine}`);
    if (body) {
      body.split("\n").forEach(line => lines.push(INDENT + line));
    }
  }

  return lines.join("\n");
}

const broadcastOriginalValue = getEnv("DISABLE_TRANSACTION_BROADCAST");
setupEnvironment();

beforeAll(
  async () => {
    const port = await launchApp();
    await device.reverseTcpPort(8081);
    await device.reverseTcpPort(port);
    await device.reverseTcpPort(52619); // To allow the android emulator to access the dummy app
    const testFileName = expect.getState().testPath?.replace(/^.*\/(.+?)(?:\.spec)?\.[^.]+$/, "$1");
    const mode = isWallet40 ? "🆕 Wallet 4.0" : "Legacy Wallet";
    allure.description(`Test file: ${testFileName} \n Test run on: ${mode}`);
  },
  process.env.CI ? 150000 : 120000,
);

afterAll(async () => {
  if (IS_FAILED && process.env.CI) {
    try {
      const logsPayload = await getLogs();
      let parsed: {
        appLogs?: unknown;
        webviewNetworkLogs?: unknown[];
        webviewConsoleLogs?: WebviewConsoleEntry[];
      };
      try {
        parsed = JSON.parse(logsPayload);
      } catch {
        parsed = { appLogs: logsPayload };
      }
      await allure.attachment(
        "App logs",
        JSON.stringify(parsed.appLogs ?? logsPayload),
        "application/json",
      );
      if (parsed.webviewNetworkLogs?.length) {
        await allure.attachment(
          "Webview Network Logs",
          JSON.stringify(parsed.webviewNetworkLogs, null, 2),
          "application/json",
        );
      }
      if (parsed.webviewConsoleLogs?.length) {
        await allure.attachment(
          "Webview Console Logs",
          formatWebviewConsoleLogs(parsed.webviewConsoleLogs),
          "text/plain",
        );
      }
    } catch (err) {
      console.warn("Failed to capture app/webview logs:", err);
    }
  }
  setEnv("DISABLE_TRANSACTION_BROADCAST", broadcastOriginalValue);
  closeBridge();
  await app.common.removeSpeculos();
});
