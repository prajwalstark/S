"use client";

import { useState } from "react";
import { Check, Copy, Link2, QrCode } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

export async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

export function ShareCard({ url, qrSvg, registrationOpen, drawn }: { url: string; qrSvg: string; registrationOpen: boolean; drawn: boolean }) {
  const [copied, setCopied] = useState(false);
  const [showQr, setShowQr] = useState(false);
  const open = registrationOpen && !drawn;
  return (
    <Card>
      <CardHeader
        eyebrow="Share link"
        title="Invite with a link"
        description={open ? "Anyone with this link can add themselves until names are drawn." : "Registration is closed — the link only works for people already invited."}
        action={open ? <Badge tone="green" dot>Open</Badge> : <Badge tone="muted">Closed</Badge>}
      />
      <div className="flex items-center gap-2 rounded-2xl border border-white/10 bg-midnight-950/50 p-1.5 pl-4">
        <Link2 className="size-4 shrink-0 text-gold-300" aria-hidden="true" />
        <input readOnly value={url} aria-label="Share link" className="min-w-0 flex-1 bg-transparent text-sm text-frost outline-none" onFocus={(e) => e.currentTarget.select()} />
        <Button
          size="sm"
          variant={copied ? "secondary" : "primary"}
          onClick={async () => {
            if (await copyText(url)) {
              setCopied(true);
              setTimeout(() => setCopied(false), 2000);
            }
          }}
        >
          {copied ? <Check className="size-4" aria-hidden="true" /> : <Copy className="size-4" aria-hidden="true" />}
          {copied ? "Copied" : "Copy"}
        </Button>
      </div>
      <button type="button" onClick={() => setShowQr((v) => !v)} className="mt-4 flex items-center gap-2 text-sm text-gold-300 hover:underline" aria-expanded={showQr}>
        <QrCode className="size-4" aria-hidden="true" />
        {showQr ? "Hide QR code" : "Show QR code"}
      </button>
      {showQr && (
        <div className="mt-4 flex justify-center rounded-2xl border border-white/[0.07] bg-midnight-950/60 p-6">
          {/* qrcode library output (trusted, generated on our server) */}
          <div className="size-48 [&_svg]:size-full" role="img" aria-label="QR code for the share link" dangerouslySetInnerHTML={{ __html: qrSvg }} />
        </div>
      )}
    </Card>
  );
}
