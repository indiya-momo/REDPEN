#!/usr/bin/env node
/**
 * 사용자 PC 직접 쓰기(Computer Use · 실제 Chrome) — 실행 전 승인 카드.
 * 예외 없음. Cursor 내장 브라우저(cursor-ide-browser)는 통과.
 */
import { allow, readStdinJson, writeJson } from "./gg-paths.mjs";

const ASK = {
  permission: "ask",
  user_message:
    "바탕화면·실제 브라우저를 보거나 클릭합니다. 이번만 허용할까요?",
  agent_message:
    "Computer Use is blocked until the user approves the hook card.",
};

function blob(payload) {
  const parts = [
    payload.tool_name,
    payload.toolName,
    payload.tool,
    payload.name,
    payload.command,
    payload.mcp_server,
    payload.server,
    payload.serverName,
    payload.server_name,
    payload.namespace,
    payload.tool_input?.namespace,
    payload.tool_input?.toolName,
    payload.tool_input?.tool_name,
    payload.arguments?.namespace,
    payload.arguments?.toolName,
  ];
  try {
    parts.push(JSON.stringify(payload));
  } catch {
    /* ignore */
  }
  return parts.map((x) => String(x || "")).join(" ").toLowerCase();
}

function isCursorIdeBrowser(s) {
  return s.includes("cursor-ide-browser") || s.includes("ide-browser");
}

function isComputerUse(s) {
  if (isCursorIdeBrowser(s) && !s.includes("computer-use") && !/computer_/.test(s)) {
    return false;
  }
  if (s.includes("cursor-computer-use")) return true;
  if (s.includes("computer-use")) return true;
  if (/(^|[^a-z])computer_(screenshot|zoom|click|move|drag|type|key|scroll|wait)/.test(s)) {
    return true;
  }
  if (s.includes("claude-in-chrome") || s.includes("claude_in_chrome")) {
    return true;
  }
  return false;
}

try {
  const payload = await readStdinJson();
  const s = blob(payload);
  if (isComputerUse(s)) {
    writeJson(ASK);
    process.exit(0);
  }
  writeJson(allow());
} catch (err) {
  writeJson({
    permission: "deny",
    user_message: "Computer Use hook error: " + String(err?.message || err),
    agent_message: String(err?.stack || err),
  });
}
