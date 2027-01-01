import { shiftDay } from "./activity";

export const challenges = [
  {minutes:60, pace:"10 minutes on six days"},
  {minutes:120, pace:"20 minutes on six days"},
  {minutes:210, pace:"30 minutes every day"}
] as const;

export type ChallengeTarget = typeof challenges[number]["minutes"];
export type ChallengeWeek = {
  week: string;
  minutes: number;
  target: ChallengeTarget | null;
  counts: Partial<Record<ChallengeTarget, number>>;
  history: {week:string; minutes:number; target:ChallengeTarget}[];
};

export function weekStart(today: string) {
  return shiftDay(today, -((new Date(today).getUTCDay() + 6) % 7));
}

export function validTarget(value: unknown): value is ChallengeTarget {
  return challenges.some(option => option.minutes === value);
}
