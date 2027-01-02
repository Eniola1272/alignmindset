import assert from "node:assert/strict";
import test from "node:test";
import { readerIdentity } from "../lib/reader/identity";

const picture = "https://lh3.googleusercontent.com/a/test=s96-c";

test("linked Google identity takes priority over stale profile fields", () => {
  const result = readerIdentity({
    identities: [{id:"provider", identity_id:"google", user_id:"reader", provider:"google",
      identity_data:{picture, full_name:"  Ada N. Okafor  "}}],
    user_metadata:{name:"Old name", avatar_url:"https://lh3.googleusercontent.com/a/other"},
    email:"private@example.test"
  });
  assert.deepEqual(result, {name:"Ada N. Okafor", initials:"AO", photo:picture});
});

test("a usable Google photo can come from either Supabase metadata field", () => {
  for (const field of ["picture", "avatar_url"]) {
    const result = readerIdentity({user_metadata:{[field]:picture, name:"Ada"}});
    assert.deepEqual(result, {name:"Ada", initials:"A", photo:picture});
  }
});

test("email-only accounts and malformed photo metadata fall back to initials", () => {
  for (const value of [undefined, {}, 42, "http://lh3.googleusercontent.com/a/photo",
    "https://lh3.googleusercontent.com.example.org/a/test", "https://example.com/photo", "data:,"]) {
    assert.deepEqual(readerIdentity({email:"ada.okafor@example.test", user_metadata:{picture:value, name:42}}),
      {name:"", photo:null, initials:"AO"});
  }
});
