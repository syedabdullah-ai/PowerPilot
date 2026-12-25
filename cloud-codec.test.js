import test from "node:test";
import assert from "node:assert/strict";
import {encodeCloudSnapshot,decodeCloudSnapshot} from "./cloud-codec.js";
const bytes=new Uint8Array(65536);
bytes.set(new TextEncoder().encode("SQLite format 3\0"));
bytes[33333]=250;
test("cloud SQLite compression round trip preserves every byte",async()=>{
  const encoded=await encodeCloudSnapshot(bytes);
  assert.equal(encoded.codec,"gzip");
  assert.ok(encoded.snapshot.length<1000);
  assert.deepEqual(await decodeCloudSnapshot({...encoded,version:1}),bytes);
});
test("invalid and oversized cloud snapshots rejected",async()=>{
  await assert.rejects(decodeCloudSnapshot({snapshot:"x",codec:"fake",version:1}));
  await assert.rejects(decodeCloudSnapshot({snapshot:"x".repeat(900001),codec:"raw",version:1}));
});
