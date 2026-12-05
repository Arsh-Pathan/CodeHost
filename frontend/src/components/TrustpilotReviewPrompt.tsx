"use client";

import React, { useEffect, useRef, useState } from 'react';
import { ExternalLink, Star, X } from 'lucide-react';
import { fetchApi } from '@/lib/api';

const TRUSTPILOT_URL = 'https://www.trustpilot.com/evaluate/code-host.online';

interface TrustpilotReviewPromptProps {
  userKey?: string;
}

export default function TrustpilotReviewPrompt({ userKey }: TrustpilotReviewPromptProps) {
  const [visible, setVisible] = useState(false);
  const checkedUserRef = useRef<string | null>(null);

  useEffect(() => {
    if (!userKey || checkedUserRef.current === userKey) return;
    checkedUserRef.current = userKey;

    const storageKey = `codehost_tp_prompted_v1_${userKey}`;
    try {
      if (localStorage.getItem(storageKey) === '1') {
        return;
      }
    } catch {
      // ignore storage errors
    }

    let cancelled = false;
    const timer = setTimeout(() => {
      void fetchApi('/auth/trustpilot-prompt')
        .then((res) => {
          if (cancelled) return;
          if (res?.prompted) {
            try {
              localStorage.setItem(storageKey, '1');
            } catch {
              // ignore
            }
            return;
          }
          if (res?.eligible) {
            setVisible(true);
            // Record once immediately so each user sees this prompt at most once across sessions
            try {
              localStorage.setItem(storageKey, '1');
            } catch {
              // ignore
            }
            void fetchApi('/auth/trustpilot-prompt', { method: 'POST' }).catch(() => {});
          }
        })
        .catch(() => {
          // Non-critical prompt fails silently
        });
    }, 1800);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [userKey]);

  const dismissPrompt = () => {
    setVisible(false);
    if (userKey) {
      try {
        localStorage.setItem(`codehost_tp_prompted_v1_${userKey}`, '1');
      } catch {
        // ignore
      }
      void fetchApi('/auth/trustpilot-prompt', { method: 'POST' }).catch(() => {});
    }
  };

  if (!visible) return null;

  return (
    <aside
      aria-label="Trustpilot feedback prompt"
      className="fixed bottom-20 md:bottom-5 right-4 sm:right-5 z-40 w-[calc(100vw-2rem)] max-w-xs sm:max-w-sm bg-white rounded-2xl border border-slate-200/90 shadow-xl shadow-slate-900/10 p-4 animate-in fade-in slide-in-from-bottom-3 duration-200"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-0.5" aria-hidden="true">
            {[0, 1, 2, 3, 4].map((idx) => (
              <span
                key={idx}
                className="w-4 h-4 bg-[#00B67A] rounded-[2px] flex items-center justify-center"
              >
                <Star size={10} className="text-white fill-white" />
              </span>
            ))}
          </div>
          <span className="text-[11px] font-black tracking-tight text-[#0F172A]">
            Trustpilot
          </span>
        </div>

        <button
          type="button"
          onClick={dismissPrompt}
          aria-label="Dismiss Trustpilot prompt"
          className="p-1 -m-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
        >
          <X size={14} />
        </button>
      </div>

      <h3 className="text-sm font-extrabold text-[#0F172A] mt-2.5">
        Enjoying CodeHost?
      </h3>
      <p className="text-xs text-slate-600 leading-relaxed mt-1">
        We&apos;re on Trustpilot now. Got 1 minute to share an honest rating and help other developers find us?
      </p>

      <div className="mt-3.5 flex items-center gap-2">
        <a
          href={TRUSTPILOT_URL}
          target="_blank"
          rel="noopener noreferrer"
          onClick={dismissPrompt}
          className="flex-1 inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#00B67A] hover:bg-[#009E69] text-white text-xs font-bold transition-colors"
        >
          <span>Rate on Trustpilot</span>
          <ExternalLink size={12} />
        </a>
        <button
          type="button"
          onClick={dismissPrompt}
          className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 text-xs font-semibold transition-colors cursor-pointer"
        >
          Not now
        </button>
      </div>
    </aside>
  );
}
