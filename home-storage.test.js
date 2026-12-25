import test from "node:test";
import assert from "node:assert/strict";
import {HOME_KEY, DEMO_KEY, workspaceFor, isWorkspaceMutation, bytesToBase64, base64ToBytes, readSnapshot, saveSnapshot, readWorkspace, saveWorkspace, readDay, saveDay} from "./home-storage.js";
const store = () => {
  const data = new Map();
  return {getItem:key => data.get(key) ?? null, setItem:(key,value)=>data.set(key,value)};
};
const sample = new Uint8Array(16384);
sample.set(new TextEncoder().encode("SQLite format 3\0"));
sample[15000]=255;
test("My Home snapshot round trips, bytes remain exact", ()=>{
  const storage=store();
  assert.equal(readSnapshot(storage,"home"),null);
  saveSnapshot(storage,"home",null,sample);
  assert.deepEqual(base64ToBytes(readSnapshot(storage,"home")),sample);
  assert.equal(readSnapshot(storage,"home"),bytesToBase64(sample));
});
test("detect concurrent writes and preserve older snapshot if quota is full", ()=>{
  const storage=store();
  saveSnapshot(storage,"home",null,sample);
  assert.throws(()=>saveSnapshot(storage,"home",null,sample),/another tab/);
  assert.throws(()=>saveSnapshot({getItem:()=>null,setItem(){throw Error("quota");}},"home",null,sample),/could not be saved/);
  assert.throws(()=>base64ToBytes(btoa("invalid")),/valid SQLite/);
});
test("classify mutation paths and keep Demo isolated", ()=>{
  assert.ok(workspaceFor("/api/home?day=2026-12-25"));
  assert.ok(isWorkspaceMutation("/api/home",{action:"save"}));
  assert.ok(isWorkspaceMutation("/api/home/schedule",{windows:[[72,88]]}));
  assert.ok(isWorkspaceMutation("/api/home/trial",{watts:100}));
  assert.equal(isWorkspaceMutation("/api/demo",{action:"save"}),true);
  assert.equal(isWorkspaceMutation("/api/demo",{action:"restore"}),true);
  assert.equal(isWorkspaceMutation("/api/home/chat",{question:"hello"}),false);
});
test("remember workspace independently from data", ()=>{
  const storage=store();
  assert.equal(readWorkspace(storage),"demo");
  saveWorkspace(storage,"home");
  assert.equal(readWorkspace(storage),"home");
  assert.equal(storage.getItem(HOME_KEY),null);
});
test("Demo and My Home never overwrite each other; remember planning day",()=>{
  const storage=store();
  saveSnapshot(storage,"home",null,sample);
  const demo=sample.slice(); demo[16000]=7;
  saveSnapshot(storage,"demo",null,demo);
  assert.notEqual(storage.getItem(HOME_KEY),storage.getItem(DEMO_KEY));
  assert.deepEqual(base64ToBytes(readSnapshot(storage,"home")),sample);
  assert.deepEqual(base64ToBytes(readSnapshot(storage,"demo")),demo);
  saveDay(storage,"2026-12-25");
  assert.equal(readDay(storage),"2026-12-25");
});
