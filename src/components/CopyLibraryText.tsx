"use client";

import { useState } from "react";
import { Copy } from "lucide-react";

export function CopyLibraryText({ text, label }: { text: string; label: string }) {
  const [message, setMessage] = useState("");
  async function copy() {
    try { await navigator.clipboard.writeText(text); setMessage("已复制"); }
    catch { setMessage("可选中上方原文复制。"); }
  }
  return <span className="library-actions"><button type="button" className="button small" onClick={() => void copy()}><Copy size={14} aria-hidden="true" />{label}</button>
    {message && <span className="secondary-text" role="status">{message}</span>}</span>;
}
