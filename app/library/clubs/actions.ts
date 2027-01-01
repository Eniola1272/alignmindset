"use server";

import { readerAccount } from "@/lib/reader/account";
import { validTarget } from "@/lib/reader/challenges";
import { validClubId, type ClubCommand, type Invitation } from "@/lib/reader/clubs";
import { validAlias } from "@/lib/reader/leaderboard";

type Result = {error?:string; preview?:Invitation; id?:string};

export async function clubAction(user:string, command:ClubCommand):Promise<Result> {
  const account = await readerAccount();
  if (!account || account.id !== user) return {error:"Your account changed. Sign in again."};
  const invalid = {error:"Check your invitation or form details."};
  const failure = {error:"Could not update your club. Refresh and try again."};
  const {db} = account;
  if (command.action === "create") {
    const {name,alias,target} = command;
    if (!validAlias(alias) || !validTarget(target) ||
      (name !== null && (typeof name !== "string" || name.trim().length < 3 || name.length > 50))) return invalid;
    const {data,error} = await db.rpc("reader_create_club",{p_name:name,p_alias:alias,p_target:target});
    return error || !data ? failure : {id:data};
  }
  if (command.action === "preview" || command.action === "join") {
    const join = command.action === "join";
    if (!validClubId(command.invite) || (join && !validAlias(command.alias))) return invalid;
    const {data,error} = await db.rpc("reader_club_invite",{
      p_invite:command.invite,p_alias:join ? command.alias : null
    });
    if (error?.code === "23505") return {error:"This alias is taken. Choose another."};
    if (error) return {error:"Could not check the invitation. Please try again."};
    if (!data) return {error:"This invitation has expired, was revoked or has already been used."};
    if (data.error) return {error:data.error};
    return join ? {id:data.id} : {preview:data};
  }
  if (!("id" in command) || !validClubId(command.id) ||
    !["invite","revoke","remove","leave"].includes(command.action) ||
    (command.action === "remove" && !validClubId(command.member))) return invalid;
  const {data,error} = await db.rpc("reader_manage_club",{
    p_club:command.id,p_action:command.action,p_member:command.member ?? null
  });
  return error || !data ? failure : {};
}
