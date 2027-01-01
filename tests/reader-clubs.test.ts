import assert from "node:assert/strict";
import test from "node:test";
import { clubLabel, validClubId, type Club } from "../lib/reader/clubs";

test("invitation return links accept a UUID, not a destination", () => {
  const token = "f5000000-0000-4000-8000-000000000001";
  assert.equal(validClubId(token),true);
  for (const value of [null, [], "", "//example.org", token+"?next=/admin", token+"/"]) {
    assert.equal(validClubId(value),false);
  }
});

test("a friendship displays the other alias, regardless of who invited whom", () => {
  const owner = {id:"1",alias:"Ada",mine:true,owner:true,minutes:30};
  const friend = {id:"2",alias:"Joan",mine:false,owner:false,minutes:10};
  const club:Club = {id:"3",name:null,owner:true,target:60,invite:null,expires:null,members:[owner]};
  assert.equal(clubLabel(club),"Friend invitation");
  assert.equal(clubLabel({...club,members:[owner,friend]}),"Joan");
  assert.equal(clubLabel({...club,owner:false,members:[{...owner,mine:false},{...friend,mine:true}]}),"Ada");
  assert.equal(clubLabel({...club,name:"Book club"}),"Book club");
});
