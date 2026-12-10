// The sheet for report and block. Opened from a chat message (then the report is about that message)
// or from the member list of a group. After a report it offers to block as well.
import { REPORT_REASONS, type ReportReason } from "@buju/shared";
import { useState, type ReactNode } from "react";
import { ApiError, useBlock, useReport, useUnblock } from "../api";
import { useLanguage, useT } from "../i18n";
import { Button, Chip, ErrorNote, OffReason } from "./ui";

export type SafetyTarget = {
  userId: number;
  displayName: string;
  blockedByMe: boolean;
  message?: { id: number; text: string };
};

type Step = "menu" | "report" | "reported" | "block" | "blocked";

export function SafetySheet({ target, onClose }: { target: SafetyTarget; onClose: () => void }) {
  const [step, setStep] = useState<Step>("menu");
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [details, setDetails] = useState("");
  const report = useReport();
  const block = useBlock();
  const unblock = useUnblock();
  const name = target.displayName;
  const t = useT();
  const { lang } = useLanguage();
  const fieldError = report.error instanceof ApiError ? report.error.fields.details : undefined;

  return (
    <Sheet onClose={onClose} title={step === "menu" ? name : step === "report" ? t("Report {name}", { name }) : step === "block" ? t("Block {name}?", { name }) : t("Thank you")}>
      {target.message && (step === "menu" || step === "report") && (
        <blockquote className="mb-4 rounded-[var(--radius-chip)] bg-card px-3 py-2 text-[15px] text-ink-soft">
          “{target.message.text}”
        </blockquote>
      )}

      {step === "menu" && (
        <div className="space-y-3">
          <Button type="button" onClick={() => setStep("report")}>
            {target.message ? t("Report this message") : t("Report {name}", { name })}
          </Button>
          {target.blockedByMe ? (
            <Button type="button" variant="quiet" disabled={unblock.isPending} onClick={() => unblock.mutate(target.userId, { onSuccess: onClose })}>
              {t("Unblock {name}", { name })}
            </Button>
          ) : (
            <Button type="button" variant="quiet" onClick={() => setStep("block")}>
              {t("Block {name}", { name })}
            </Button>
          )}
          <Button type="button" variant="quiet" className="border-transparent" onClick={onClose}>
            {t("Cancel")}
          </Button>
        </div>
      )}

      {step === "report" && (
        <form
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            if (!reason) return;
            report.mutate(
              { userId: target.userId, messageId: target.message?.id, reason, details },
              { onSuccess: () => setStep("reported") },
            );
          }}
        >
          <p className="mb-3 text-[15px] leading-relaxed text-ink-soft">
            {t("Only the BUJU team sees reports. {name} is not told who reported.", { name })}
          </p>
          <fieldset>
            <legend className="mb-2 text-[15px] font-semibold">{t("What happened?")}</legend>
            <div className="flex flex-wrap gap-2">
              {REPORT_REASONS.map((r) => (
                <Chip key={r.code} selected={reason === r.code} onClick={() => setReason(r.code)}>
                  {lang === "zh" ? r.nameZh : r.nameEn}
                </Chip>
              ))}
            </div>
          </fieldset>
          <label className="mt-4 block">
            <span className="mb-1.5 block text-[15px] font-semibold">
              {t("More details")} {reason === "other" ? "" : <span className="font-normal text-ink-soft">{t("(optional)")}</span>}
            </span>
            <textarea
              name="details"
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              maxLength={500}
              rows={3}
              className="w-full resize-none rounded-[var(--radius-inner)] border border-line-strong bg-card px-4 py-3 text-[16px]"
            />
          </label>
          {fieldError && <ErrorNote>{t(fieldError)}</ErrorNote>}
          {report.error && !fieldError && <ErrorNote>{t(report.error.message)}</ErrorNote>}
          <div className="mt-5 space-y-3">
            <Button type="submit" disabled={!reason || report.isPending} aria-describedby={reason ? undefined : "report-reason-missing"}>
              {report.isPending ? t("Sending…") : t("Send report")}
            </Button>
            {!reason && (
              <OffReason id="report-reason-missing" className="-mt-1 text-center">
                {t("Choose what happened first")}
              </OffReason>
            )}
            <Button type="button" variant="quiet" onClick={onClose}>
              {t("Cancel")}
            </Button>
          </div>
        </form>
      )}

      {step === "reported" && (
        <div className="space-y-3">
          <p className="text-[15px] leading-relaxed">
            {t("The BUJU team will look at your report. If you are in danger right now, call the police: 110.")}
          </p>
          {!target.blockedByMe && (
            <Button type="button" onClick={() => setStep("block")}>
              {t("Also block {name}", { name })}
            </Button>
          )}
          <Button type="button" variant="quiet" onClick={onClose}>
            {t("Done")}
          </Button>
        </div>
      )}

      {step === "block" && (
        <div className="space-y-3">
          <ul className="list-disc space-y-1 pl-5 text-[15px] leading-relaxed">
            <li>{t("You no longer see {name}'s messages.", { name })}</li>
            <li>{t("BUJU never puts the two of you into one group again.")}</li>
            <li>{t("{name} is not told. You can unblock later in your profile.", { name })}</li>
          </ul>
          {block.error && <ErrorNote>{t(block.error.message)}</ErrorNote>}
          <Button type="button" disabled={block.isPending} onClick={() => block.mutate(target.userId, { onSuccess: () => setStep("blocked") })}>
            {t("Block {name}", { name })}
          </Button>
          <Button type="button" variant="quiet" onClick={onClose}>
            {t("Cancel")}
          </Button>
        </div>
      )}

      {step === "blocked" && (
        <div className="space-y-3">
          <p className="text-[15px] leading-relaxed">{t("{name} is blocked. You can also leave this group from the member list.", { name })}</p>
          <Button type="button" onClick={onClose}>
            {t("Done")}
          </Button>
        </div>
      )}
    </Sheet>
  );
}

/** A sheet that slides up from the bottom of the phone column. */
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <div className="fixed inset-0 z-30 mx-auto flex max-w-[430px] items-end bg-ink/40" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(event) => event.stopPropagation()}
        className="max-h-[90dvh] w-full overflow-y-auto rounded-t-[28px] bg-paper px-5 pt-6 pb-[max(24px,env(safe-area-inset-bottom))] shadow-[var(--shadow-lift)]"
      >
        <h2 className="mb-4 text-2xl font-bold">{title}</h2>
        {children}
      </div>
    </div>
  );
}
