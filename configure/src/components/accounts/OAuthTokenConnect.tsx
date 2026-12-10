// SPDX-License-Identifier: AGPL-3.0-or-later WITH AdditionRef-AIOMetadata-FSL-linking
// Copyright (C) 2021-2026 cedya77 and AIOMetadata contributors, see NOTICE
import { useEffect, useRef, useState } from "react";
import { useConfig } from "@/contexts/ConfigContext";
import { acceptsOAuthMessage } from "@/household/personal-onboarding";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ExternalLink, Loader2 } from "lucide-react";
import { toast } from "sonner";

interface OAuthTokenConnectProps {
  provider: 'simkl' | 'anilist' | 'mal';
  authUrl: string;
  label: string;
  onConnected: (tokenId: string, username: string) => void;
}

export function OAuthTokenConnect({ provider, authUrl, label, onConnected }: OAuthTokenConnectProps) {
  const { householdOnboardingEnabled } = useConfig();
  const popup = useRef<Window | null>(null);
  const [tokenId, setTokenId] = useState('');
  const [checking, setChecking] = useState(false);

  const check = async (received?: string) => {
    const value = (received ?? tokenId).trim();
    if (!value || checking) return;
    setChecking(true);
    try {
      const response = await fetch('/api/oauth/token/info', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tokenId: value }),
      });
      const data = response.ok ? await response.json() : null;
      if (data?.provider !== provider) throw new Error(`That is not a ${label} token ID`);
      onConnected(value, String(data.username ?? ''));
      setTokenId('');
      if (householdOnboardingEnabled) {
        popup.current?.close();
        popup.current = null;
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : `Could not check the ${label} token`);
    } finally {
      setChecking(false);
    }
  };

  useEffect(() => {
    if (!householdOnboardingEnabled) return;
    const receive = (event: MessageEvent) => {
      if (!acceptsOAuthMessage(event, window.location.origin, popup.current, provider)) return;
      void check(event.data.tokenId);
    };
    window.addEventListener('message', receive);
    return () => window.removeEventListener('message', receive);
  });

  return (
    <div className="space-y-2">
      <Button size="sm" variant="outline" onClick={() => {
        const opened = window.open(authUrl, '_blank', 'width=600,height=700');
        if (householdOnboardingEnabled) {
          popup.current = opened;
          if (!opened) toast.error('Allow popups, then authorize again.');
        }
      }}>
        <ExternalLink className="mr-1.5 h-4 w-4" /> Authorize {label}
      </Button>
      <div className="flex items-center gap-2">
        <Input
          value={tokenId}
          onChange={(e) => setTokenId(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') check(); }}
          placeholder="Token ID shown after authorizing"
          className="h-8 font-mono text-xs"
          aria-label={`${label} token ID`}
        />
        <Button size="sm" disabled={checking || !tokenId.trim()} onClick={() => void check()}>
          {checking ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Connect'}
        </Button>
      </div>
      <p className="text-[11px] text-muted-foreground">{householdOnboardingEnabled
        ? 'Sign in as yourself in the popup. Your connection returns automatically; if the browser separates the windows, paste the Token ID instead.'
        : 'Sign in as this user in the window that opens, then paste the Token ID it shows.'}</p>
    </div>
  );
}
