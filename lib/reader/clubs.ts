import type { ChallengeTarget } from "./challenges";

export type Membership = {id:string; alias:string; minutes:number; mine:boolean; owner:boolean};
export type Club = {
  id:string;
  name:string | null;
  target:ChallengeTarget;
  owner:boolean;
  invite:string | null;
  expires:string | null;
  members:Membership[];
};
export type Invitation = {name:string | null; target:ChallengeTarget; host:string};
export type ClubCommand =
  | {action:"create"; name:string | null; target:number; alias:string}
  | {action:"preview" | "join"; invite:string; alias?:string}
  | {action:"leave" | "invite" | "revoke" | "remove"; id:string; member?:string};

export const clubReturnCookie = "align_reader_club_return";
const destinations = ["/library/profile", "/library/challenges", "/library/leaderboard", "/library/clubs"];

export function readerReturnPath(value: string | undefined) {
  if (validClubId(value)) return "/library/clubs#invite=" + value;
  if (value === "clubs") return "/library/clubs";
  return value && destinations.includes(value) ? value : "/library?login=success";
}
export function validClubId(value:unknown): value is string {
  return typeof value === "string" && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(value);
}

export function clubLabel(club:Club) {
  return club.name ?? club.members.find(m=>!m.mine)?.alias ?? "Friend invitation";
}
