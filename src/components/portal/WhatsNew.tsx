import { useRouter } from "@tanstack/react-router";
import { X } from "lucide-react";
import { useEffect, useState } from "react";

import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import { needsFlow } from "@/lib/os/how-we-flow";
import { useStudioSession } from "@/lib/studio-session";
import { latestRelease, whatsNewNoticeId } from "@/lib/whats-new";
import { cn } from "@/lib/utils";

const localKey = (profileId: string, noticeId: string) => `say-sukii-${noticeId}:${profileId}`;

/** whether this admin has been walked through the release, on any device */
async function seenRelease(profileId: string, noticeId: string, devPreview: boolean) {
  try {
    if (localStorage.getItem(localKey(profileId, noticeId)) === "done") return true;
  } catch {
    // nothing kept in this browser
  }
  if (devPreview) return false;
  const { data, error } = await supabase
    .from("notice_states")
    .select("notice_id")
    .eq("profile_id", profileId)
    .eq("notice_id", noticeId)
    .not("cleared_at", "is", null)
    .maybeSingle();
  // a studio that can't say shows nothing, rather than the same walkthrough every visit
  if (error) return true;
  return Boolean(data);
}

/** kept on their account, so their other devices don't show it again */
function markSeen(profileId: string, noticeId: string, devPreview: boolean) {
  try {
    localStorage.setItem(localKey(profileId, noticeId), "done");
  } catch {
    // kept for this visit
  }
  if (devPreview) return;
  const at = new Date().toISOString();
  void supabase
    .from("notice_states")
    .upsert(
      { profile_id: profileId, notice_id: noticeId, cleared_at: at, read_at: at, updated_at: at },
      { onConflict: "profile_id,notice_id" },
    )
    .then(({ error }) => {
      if (error) console.warn("what's new wasn't kept as seen:", error.message);
    });
}

// locally, it can be opened again to look at it
export const WHATS_NEW_OPEN_EVENT = "say-sukii-whats-new-open";

/**
 * What's new, for the admins: the first time they open the studio after new things ship, a short
 * walkthrough, one new thing at a time, with "show me" to go to it. Once they've been through it or
 * closed it, it's kept on their account and never comes back, on any device. Team members never see
 * it.
 */
export function WhatsNew() {
  const { profile, devPreview } = useStudioSession();
  const router = useRouter();
  const release = latestRelease();
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState(0);
  const noticeId = release ? whatsNewNoticeId(release) : "";
  const isAdmin = profile.role === "admin";

  useEffect(() => {
    if (!release || !isAdmin || needsFlow(profile)) return;
    let stop = false;
    void seenRelease(profile.id, noticeId, devPreview).then((seen) => {
      if (stop || seen) return;
      // a moment after the page settles, so it isn't the first thing in the way
      window.setTimeout(() => {
        if (stop) return;
        setStep(0);
        setOpen(true);
      }, 900);
    });
    return () => {
      stop = true;
    };
  }, [release, isAdmin, profile, noticeId, devPreview]);

  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const reopen = () => {
      setStep(0);
      setOpen(true);
    };
    window.addEventListener(WHATS_NEW_OPEN_EVENT, reopen);
    return () => window.removeEventListener(WHATS_NEW_OPEN_EVENT, reopen);
  }, []);

  if (!release || !isAdmin) return null;
  const current = release.steps[step];
  if (!current) return null;
  const last = step === release.steps.length - 1;

  function finish() {
    setOpen(false);
    markSeen(profile.id, noticeId, devPreview);
  }

  function showMe(href: string) {
    finish();
    void router.history.push(href);
  }

  return (
    <Dialog open={open} onOpenChange={(next) => (next ? setOpen(true) : finish())}>
      <DialogContent
        overlayClassName="studio-task-veil"
        className="studio-task-modal studio-whats-new"
        hideClose
        onOpenAutoFocus={(event) => event.preventDefault()}
      >
        <div className="studio-whats-new-head">
          <p className="studio-kicker">new in the studio · {release.when}</p>
          <DialogClose className="studio-task-close" aria-label="Close">
            <X aria-hidden="true" />
          </DialogClose>
        </div>
        <DialogTitle className="studio-whats-new-title">{current.title}</DialogTitle>
        <DialogDescription className="studio-whats-new-body">{current.body}</DialogDescription>
        {current.href ? (
          <button
            type="button"
            className="studio-whats-new-show"
            onClick={() => showMe(current.href!)}
          >
            show me
          </button>
        ) : null}
        <div className="studio-whats-new-foot">
          <span
            className="studio-whats-new-dots"
            aria-label={`${step + 1} of ${release.steps.length}`}
          >
            {release.steps.map((item, index) => (
              <button
                key={item.title}
                type="button"
                aria-label={item.title}
                className={cn(index === step && "is-on")}
                onClick={() => setStep(index)}
              />
            ))}
          </span>
          <span className="studio-whats-new-go">
            {step > 0 ? (
              <button type="button" className="studio-ghost" onClick={() => setStep(step - 1)}>
                back
              </button>
            ) : null}
            <button
              type="button"
              className="studio-today-go"
              onClick={() => (last ? finish() : setStep(step + 1))}
            >
              {last ? "got it" : "next"}
            </button>
          </span>
        </div>
      </DialogContent>
    </Dialog>
  );
}
