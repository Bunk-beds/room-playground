import { useRef, useState } from "react";
import type { DeterministicResult, FengShuiReport, RoomPlan } from "@/types/room";
import { URL_HASH_WARN_CHARS } from "@/types/room";
import { collapseFindings } from "@/engine/findings";

interface FengShuiPanelProps {
  plan: RoomPlan;
  deterministic: DeterministicResult;
  onSelectItem: (id: string) => void;
}

type Phase = "idle" | "loading" | "done" | "error";

export function FengShuiPanel({ plan, deterministic, onSelectItem }: FengShuiPanelProps) {
  const [phase, setPhase] = useState<Phase>("idle");
  const [report, setReport] = useState<FengShuiReport | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Spec: don't re-POST an identical plan until it mutates.
  const analyzedHash = useRef<string | null>(null);

  const deterministicTotal = deterministic.ergonomics + deterministic.formSchool;

  const analyze = async () => {
    const hash = JSON.stringify({ plan, deterministic });
    if (report && analyzedHash.current === hash) {
      setPhase("done");
      return;
    }
    setPhase("loading");
    setError(null);
    try {
      const res = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plan, deterministic }),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(body.error ?? `Request failed (${res.status})`);
      }
      setReport((await res.json()) as FengShuiReport);
      setPhase("done");
      analyzedHash.current = hash;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Analysis failed");
      setPhase("error");
    }
  };

  return (
    <section className="panel" aria-label="Feng Shui and ergonomics score">
      <details className="panel-details" open>
      <summary>Layout Score</summary>
      <div className="score-row">
        <span className="score-big">{report ? report.totalScore : deterministicTotal}</span>
        <span className="small">
          / 100 {report ? (report.degraded ? "(deterministic only)" : "with AI review") : "(deterministic, run AI review for full score)"}
        </span>
      </div>
      <ScoreBar label={`Ergonomics & circulation (${deterministic.ergonomics}/35)`} value={deterministic.ergonomics} max={35} />
      <ScoreBar label={`Form School (${deterministic.formSchool}/35)`} value={deterministic.formSchool} max={35} />
      {report && (
        <>
          <ScoreBar label={`Visual balance (AI, ${report.breakdown.visualBalanceAi}/10)`} value={report.breakdown.visualBalanceAi} max={10} />
          <ScoreBar label={`Functional zoning (AI, ${report.breakdown.zoningAi}/10)`} value={report.breakdown.zoningAi} max={10} />
          <ScoreBar label={`Style alignment (AI, ${report.breakdown.styleAlignmentAi}/10)`} value={report.breakdown.styleAlignmentAi} max={10} />
        </>
      )}

      <button className="primary" onClick={analyze} disabled={phase === "loading"} style={{ width: "100%", marginBottom: 10 }}>
        {phase === "loading" ? "Reviewing..." : "Analyze layout (AI review)"}
      </button>

      {phase === "error" && <p className="notice">{error}. The deterministic score above is still valid.</p>}
      {report?.degraded && (
        <p className="notice">AI review is unavailable right now, so the score shows deterministic findings only.</p>
      )}

      <h3 style={{ fontSize: 13, margin: "10px 0 6px" }}>Findings</h3>
      {report && report.degraded === false && (
        <FindingsList findings={report.findings.filter((f) => f.source === "ai")} plan={plan} onSelectItem={onSelectItem} />
      )}
      <FindingsList findings={deterministic.findings} plan={plan} onSelectItem={onSelectItem} />
      {report && !report.degraded && report.recommendations.length > 0 && (
        <>
          <h3 style={{ fontSize: 13, margin: "10px 0 6px" }}>Recommendations</h3>
          {report.recommendations
            .slice()
            .sort((a, b) => a.priority - b.priority)
            .map((rec, i) => (
              <button key={i} className="rec" onClick={() => rec.targetItemIds.forEach(onSelectItem)}>
                <strong>{rec.priority}. </strong>
                {rec.action}
              </button>
            ))}
        </>
      )}
      <p className="small" style={{ marginTop: 8 }}>
        Scores are guidance, not a substitute for professional advice. Share links warn above {URL_HASH_WARN_CHARS} characters.
      </p>
      </details>
    </section>
  );
}

function ScoreBar({ label, value, max }: { label: string; value: number; max: number }) {
  return (
    <div>
      <span className="small">{label}</span>
      <div className="bar">
        <div style={{ width: `${(value / max) * 100}%` }} />
      </div>
    </div>
  );
}

function labelFor(plan: RoomPlan | undefined, id: string): string {
  if (!plan) return id;
  const item = plan.furniture.find((f) => f.instanceId === id);
  if (item) return item.label;
  const el = plan.architecturalElements.find((e) => e.id === id);
  if (el) {
    const n = id.match(/(\d+)$/)?.[1];
    const base = el.type === "door" && el.isPrimaryEntry ? "Entry door" : el.type.charAt(0).toUpperCase() + el.type.slice(1);
    return n ? `${base} ${n}` : base;
  }
  return "Item";
}

function FindingsList({
  findings,
  plan,
  onSelectItem,
}: {
  findings: FengShuiReport["findings"];
  plan?: RoomPlan;
  onSelectItem: (id: string) => void;
}) {
  if (findings.length === 0) return <p className="notice">No findings for this group.</p>;
  return (
    <div>
      {collapseFindings(findings).map((f, i) => (
        <div key={`${f.ruleId}-${i}`} className={`finding ${f.severity}`}>
          <div className="title">{f.title}</div>
          <div className="body">{f.explanation}</div>
          {f.affectedItemIds.length > 0 && (
            <div className="body">
              {f.affectedItemIds.map((id) => (
                <button key={id} style={{ padding: "0 4px", marginRight: 4 }} onClick={() => onSelectItem(id)}>
                  {labelFor(plan, id)}
                </button>
              ))}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}