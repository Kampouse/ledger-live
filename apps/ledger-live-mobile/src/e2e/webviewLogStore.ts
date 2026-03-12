/**
 * Store for WebView network and console logs collected during e2e tests.
 * Used to attach webapp logs to Allure reports (similar to e2e/desktop WebviewLogCollector).
 */

export interface WebviewNetworkLog {
  timestamp: string;
  method: string;
  url: string;
  status?: number;
  duration?: number;
  failureText?: string;
}

export interface WebviewConsoleLog {
  timestamp: string;
  level: string;
  text: string;
}

const MAX_NETWORK_LOGS = 500;
const MAX_CONSOLE_LOGS = 200;

const networkLogs: WebviewNetworkLog[] = [];
const consoleLogs: WebviewConsoleLog[] = [];

export const webviewLogStore = {
  addNetworkLog(entry: WebviewNetworkLog) {
    networkLogs.unshift(entry);
    while (networkLogs.length > MAX_NETWORK_LOGS) {
      networkLogs.pop();
    }
  },

  addConsoleLog(entry: WebviewConsoleLog) {
    consoleLogs.unshift(entry);
    while (consoleLogs.length > MAX_CONSOLE_LOGS) {
      consoleLogs.pop();
    }
  },

  getNetworkLogs(): WebviewNetworkLog[] {
    return [...networkLogs];
  },

  getConsoleLogs(): WebviewConsoleLog[] {
    return [...consoleLogs];
  },

  clear() {
    networkLogs.length = 0;
    consoleLogs.length = 0;
  },
};
