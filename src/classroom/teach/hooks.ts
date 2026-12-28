import { useCallback, useEffect, useState } from "react";
import { useOutletContext } from "react-router";
import type { ClassDetail, GradebookForm, NicknameDecision, Seat, Workspace } from "../../core/classApi";
import { decideNicknames, getClass, type Problem, type Reply } from "../api";

export interface TeachContext {
  workspace: Workspace;
  reload: () => Promise<void>;
  /** For any reply that failed: a lost sign-in shows the sign-in page. */
  failed: (problem: Problem) => void;
}
/** What every page inside TeachApp shares. */
export const useTeach = () => useOutletContext<TeachContext>();

export const FORMS: Record<GradebookForm, string> = {
  done: "Done or not done",
  points: "Points",
  percent: "Percent",
};

export const DAY = 86_400_000;

/** For a date box, in this computer's time zone: "2027-01-15" or "2027-01-15T23:59". */
export function boxDate(at: number, withTime = false): string {
  const d = new Date(at - new Date(at).getTimezoneOffset() * 60_000).toISOString();
  return d.slice(0, withTime ? 16 : 10);
}
/** NaN when the box is empty. */
export const fromBox = (value: string) => new Date(value.length === 10 ? `${value}T23:59` : value).getTime();

/** The end of June next, or this year's if it's still to come by a month. */
export function usualYearEnd(now = new Date()): number {
  const year = now.getMonth() >= 5 ? now.getFullYear() + 1 : now.getFullYear();
  return new Date(year, 5, 30, 23, 59).getTime();
}

/** Runs one change at a time, and shows what went wrong. */
export function useAction() {
  const { failed } = useTeach();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);
  const run = useCallback(
    async <T>(work: Promise<Reply<T>>): Promise<T | null> => {
      setBusy(true);
      setProblem(null);
      const reply = await work;
      setBusy(false);
      if (reply.ok) return reply.data;
      setProblem(reply.problem);
      failed(reply.problem);
      return null;
    },
    [failed],
  );
  return { run, busy, problem };
}

export function useClassDetail(id: string) {
  const { failed } = useTeach();
  const [detail, setDetail] = useState<ClassDetail | null>(null);
  /** When the results arrived, so that one page never mixes two times. */
  const [now, setNow] = useState(0);
  const [problem, setProblem] = useState<Problem | null>(null);
  const reload = useCallback(async () => {
    const reply = await getClass(id);
    if (reply.ok) {
      setProblem(null);
      setDetail(reply.data);
      setNow(Date.now());
    } else {
      setProblem(reply.problem);
      failed(reply.problem);
    }
  }, [id, failed]);
  useEffect(() => {
    void (async () => reload())();
  }, [reload]);
  return { detail, now, reload, problem };
}

/** Sends the teacher's answer about some seats' nicknames, then loads the class again. */
export function useNicknames(classId: string, reload: () => Promise<void>) {
  const { run, busy, problem } = useAction();
  const { reload: reloadAll } = useTeach();
  const decide = async (seats: Seat[], decision: NicknameDecision) => {
    const answers = seats.flatMap((s) => {
      const nickname = decision === "remove" ? s.nickname : s.proposed;
      return nickname === null ? [] : [{ seat: s.id, nickname, decision }];
    });
    await run(decideNicknames(classId, answers));
    // Loaded again even if it failed, in case a student changed something. The list for games comes with the classes.
    await Promise.all([reload(), reloadAll()]);
  };
  return { decide, busy, problem };
}
